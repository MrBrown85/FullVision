import AVFoundation
import Foundation
import Observation

/// What the microphone made: one part, ready to upload.
struct Take: Equatable, Sendable {
  let file: URL, ms: Int, peaks: [Double], bytes: Int
  /// The take kept on the server as it was recorded, deleted once the part is up.
  var kept: String?
  /// AAC in an MP4 file, which storage takes and every iPhone and browser plays.
  static let mime = "audio/mp4"
}

/// The microphone, through Apple's audio engine: AAC, mono, 64 kbps, so a minute is about half a megabyte, written in
/// 10-second pieces that go to the server as they are made (KeptTakes), so a dropped phone or a closed app loses at most
/// the last few seconds. A phone call or Siri pauses it, as the Voice Memos app does; the student carries on with
/// Resume.
@MainActor @Observable
final class Recorder {
  enum State: Equatable { case idle, recording, paused }
  private(set) var state = State.idle
  private(set) var seconds: TimeInterval = 0
  /// How loud it is now, 0 to 1, for the meter.
  private(set) var level: Double = 0
  /// The student said no to the microphone: Settings is where it is turned on.
  private(set) var denied = false
  private(set) var failed = false
  /// Get Ready (docs/decisions/2026-12-04-record-get-ready.md): the microphone is open and its level shows, but
  /// nothing is kept until Start Recording has counted 3, 2, 1.
  private(set) var ready = false
  /// Sound was heard while getting ready.
  private(set) var heard = false
  /// Nothing heard for 8 seconds of getting ready.
  private(set) var quiet = false
  private var openedAt = Date()

  /// What the Lock Screen says while recording: the piece, the teacher's aim, and the seconds already in earlier parts.
  var about: (piece: RecordingAttributes, before: TimeInterval)?
  private var live: String?
  private var engine: AVAudioEngine?
  private var segmenter: Segmenter?
  private var gate = Gate()
  private var take: String?
  private var takes: KeptTakes?
  private var levels: [Double] = []
  private var ticking: Task<Void, Never>?
  private var listening: Task<Void, Never>?
  private let folder: URL

  /// The most peaks the server keeps for a part's waveform.
  nonisolated static let peakCount = 400
  /// A part is at most 3 hours.
  static let longest: TimeInterval = 3 * 3600

  init(folder: URL = Recorder.folder) { self.folder = folder }

  /// Where parts wait until they are uploaded: kept across launches, not backed up.
  nonisolated static var folder: URL {
    let url = URL.applicationSupportDirectory.appending(path: "Recordings", directoryHint: .isDirectory)
    try? FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
    var values = URLResourceValues()
    values.isExcludedFromBackup = true
    var marked = url
    try? marked.setResourceValues(values)
    return url
  }

  /// Get Ready: asks for the microphone, opens it and shows its level, keeping nothing.
  func open() async {
    guard engine == nil, state == .idle else { return }
    (failed, denied, heard, quiet) = (false, false, false, false)
    guard await AVAudioApplication.requestRecordPermission() else {
      denied = true
      return
    }
    do {
      let audio = AVAudioSession.sharedInstance()
      try audio.setCategory(.playAndRecord, mode: .spokenAudio, options: [.defaultToSpeaker, .allowBluetoothHFP])
      try audio.setActive(true)
      let engine = AVAudioEngine()
      let format = engine.inputNode.outputFormat(forBus: 0)
      guard format.sampleRate > 0 else { throw CocoaError(.fileReadUnknown) }
      let gate = Gate()
      engine.inputNode.installTap(onBus: 0, bufferSize: 4096, format: format) { buffer, _ in gate.heard(buffer) }
      try engine.start()
      (self.engine, self.gate, ready, openedAt) = (engine, gate, true, Date())
      tick()
      listen()
    } catch {
      failed = true
      end()
    }
  }

  /// Records a part of `piece` from the open microphone, each piece kept through `takes` as it is made.
  func start(_ piece: String, takes: KeptTakes?) async {
    if engine == nil { await open() }
    guard let engine, state == .idle, ready else { return }
    do {
      let id = takes?.begin(piece, mime: Take.mime)
      let made = try Segmenter(rate: engine.inputNode.outputFormat(forBus: 0).sampleRate, keepingAll: id == nil) {
        piece in Task { @MainActor in if let id { takes?.add(piece, to: id) } }
      }
      gate.segmenter = made
      gate.on = true
      (segmenter, take, self.takes, levels, state, ready) = (made, id, takes, [], .recording, false)
      if let about { live = Live.recording(about.piece, at: about.before) }
    } catch {
      failed = true
      end()
    }
  }

  /// Cancel from Get Ready: the microphone closes.
  func close() { if state == .idle { end() } }

  func pause() {
    guard state == .recording else { return }
    gate.on = false
    state = .paused
    Live.clock(live, running: false, at: (about?.before ?? 0) + seconds)
    level = 0
  }

  func resume() {
    guard state == .paused else { return }
    if engine?.isRunning == false { try? engine?.start() }
    guard engine?.isRunning == true else { return }
    gate.on = true
    state = .recording
    Live.clock(live, running: true, at: (about?.before ?? 0) + seconds)
  }

  /// The part as it stands, or nil when it is too short to keep (under half a second).
  func stop() async -> Take? {
    guard let segmenter, state != .idle else { return nil }
    gate.on = false
    await segmenter.finish()
    let ms = Int((segmenter.seconds * 1000).rounded())
    let (id, takes) = (take, self.takes)
    for piece in segmenter.made where id != nil { takes?.add(piece, to: id!) }
    end()
    let joined = id.flatMap { takes?.whole($0) } ?? Self.join(segmenter.made)
    guard ms >= 500, let joined, let file = await Self.plain(joined, into: folder) else {
      if let id { takes?.done(id) }
      return nil
    }
    let bytes = (try? file.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0
    return Take(file: file, ms: ms, peaks: Self.peaks(levels), bytes: bytes, kept: id)
  }

  /// Throw It Away: the part is gone, here and on the server.
  func discard() {
    guard let segmenter else { return }
    segmenter.cancel()
    if let take { takes?.done(take) }
    end()
  }

  private func end() {
    Live.end(live)
    live = nil
    ticking?.cancel()
    listening?.cancel()
    engine?.inputNode.removeTap(onBus: 0)
    engine?.stop()
    gate.segmenter = nil
    (engine, segmenter, take, takes, state, seconds, level, ready) = (nil, nil, nil, nil, .idle, 0, 0, false)
    try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
  }

  private func tick() {
    ticking = Task { [weak self] in
      while !Task.isCancelled {
        try? await Task.sleep(for: .milliseconds(100))
        guard let self, self.engine != nil else { return }
        if let segmenter = self.segmenter { self.seconds = segmenter.seconds }
        if self.seconds >= Self.longest { return _ = await self.stop() as Take? }
        guard self.state == .recording || self.ready else { continue }
        // Decibels to 0–1, the quiet room near 0.
        let loud = max(0, min(1, (self.gate.loudness + 50) / 50))
        self.level = loud
        if self.ready {
          if loud > 0.05 { (self.heard, self.quiet) = (true, false) }
          if !self.heard, Date().timeIntervalSince(self.openedAt) > 8 { self.quiet = true }
        } else {
          self.levels.append(loud * 100)
        }
      }
    }
  }

  /// A call or Siri takes the microphone: the part pauses.
  private func listen() {
    listening = Task { [weak self] in
      for await _ in NotificationCenter.default.notifications(named: AVAudioSession.interruptionNotification) {
        self?.pause()
      }
    }
  }

  /// The pieces joined in memory, when no take keeps them (no one signed in).
  private static func join(_ pieces: [Segmenter.Piece]) -> URL? {
    guard !pieces.isEmpty else { return nil }
    let out = URL.temporaryDirectory.appending(path: UUID().uuidString + ".mp4")
    return (try? pieces.reduce(Data()) { $0 + $1.data }.write(to: out)) == nil ? nil : out
  }

  /// The pieces as one ordinary M4A, its sound untouched, so every player knows its length at once.
  static func plain(_ joined: URL, into folder: URL) async -> URL? {
    defer { try? FileManager.default.removeItem(at: joined) }
    let out = folder.appending(path: UUID().uuidString + ".m4a")
    guard
      let session = AVAssetExportSession(asset: AVURLAsset(url: joined), presetName: AVAssetExportPresetPassthrough),
      (try? await session.export(to: out, as: .m4a)) != nil
    else { return nil }
    return out
  }

  /// The loudness, at most 400 values from 0 to 100: each the loudest of its stretch.
  nonisolated static func peaks(_ levels: [Double]) -> [Double] {
    guard levels.count > peakCount else { return levels.map { ($0 * 10).rounded() / 10 } }
    let size = Double(levels.count) / Double(peakCount)
    return (0..<peakCount).map { at in
      let from = Int(Double(at) * size)
      let to = min(levels.count, max(from + 1, Int(Double(at + 1) * size)))
      return ((levels[from..<to].max() ?? 0) * 10).rounded() / 10
    }
  }
}

/// What the microphone's thread and the recorder share: whether sound is being kept, and how loud the last of it was.
final class Gate: @unchecked Sendable {
  private let lock = NSLock()
  private var taking = false
  private var decibels: Double = -160

  var on: Bool {
    get { lock.withLock { taking } }
    set { lock.withLock { taking = newValue } }
  }
  var loudness: Double { lock.withLock { decibels } }
  /// Where sound goes while `on`.
  var segmenter: Segmenter? {
    get { lock.withLock { sink } }
    set { lock.withLock { sink = newValue } }
  }
  private var sink: Segmenter?

  /// The buffer's loudness, in decibels; kept, while `on`.
  func heard(_ buffer: AVAudioPCMBuffer) {
    guard let channel = buffer.floatChannelData?[0], buffer.frameLength > 0 else { return }
    var sum: Float = 0
    for at in 0..<Int(buffer.frameLength) { sum += channel[at] * channel[at] }
    let rms = sqrt(sum / Float(buffer.frameLength))
    let said = rms > 0 ? Double(20 * log10(rms)) : -160
    let into = lock.withLock {
      decibels = said
      return taking ? sink : nil
    }
    into?.append(buffer)
  }
}

/// Plays one part, only what of it is kept. The server's links last a minute, so each play asks for a new one.
@MainActor @Observable
final class PartPlayer {
  private(set) var playing: String?
  private var player: AVPlayer?
  private var stopper: Any?
  private var ending: Task<Void, Never>?
  private var failing: NSKeyValueObservation?

  func play(_ part: String, _ url: URL, from: Int, to: Int) {
    stop()
    try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio)
    try? AVAudioSession.sharedInstance().setActive(true)
    let made = AVPlayer(url: url)
    let end = CMTime(value: CMTimeValue(to), timescale: 1000)
    stopper = made.addBoundaryTimeObserver(forTimes: [NSValue(time: end)], queue: .main) { [weak self] in
      MainActor.assumeIsolated { self?.stop() }
    }
    made.seek(to: CMTime(value: CMTimeValue(from), timescale: 1000), toleranceBefore: .zero, toleranceAfter: .zero)
    made.play()
    (player, playing) = (made, part)
    // A file that won't play stops at once rather than showing Stop.
    failing = made.currentItem?.observe(\.status) { item, _ in
      guard item.status == .failed else { return }
      Task { @MainActor [weak self] in self?.stop() }
    }
    // Kept to the end of the file: the boundary may fall after its last sound, so the end itself stops it too.
    ending = Task { [weak self] in
      for await _ in NotificationCenter.default.notifications(named: AVPlayerItem.didPlayToEndTimeNotification) {
        if self?.player === made { self?.stop() }
        return
      }
    }
  }

  func stop() {
    if let stopper { player?.removeTimeObserver(stopper) }
    player?.pause()
    ending?.cancel()
    failing?.invalidate()
    (player, playing, stopper, ending, failing) = (nil, nil, nil, nil, nil)
  }
}
