import AVFoundation
import Foundation
import Observation

/// What the microphone made: one part, ready to upload.
struct Take: Equatable, Sendable {
  let file: URL, ms: Int, peaks: [Double], bytes: Int
  /// AAC in an MP4 file, which storage takes and every iPhone and browser plays.
  static let mime = "audio/mp4"
}

/// The microphone, through Apple's own recorder: AAC, mono, 64 kbps, so a minute is about half a megabyte. A phone
/// call or Siri pauses it, as the Voice Memos app does; the student carries on with Resume.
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

  /// What the Lock Screen says while recording: the piece, the teacher's aim, and the seconds already in earlier parts.
  var about: (piece: RecordingAttributes, before: TimeInterval)?
  private var live: String?
  private var recorder: AVAudioRecorder?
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

  func start() async {
    guard state == .idle else { return }
    (failed, denied) = (false, false)
    guard await AVAudioApplication.requestRecordPermission() else {
      denied = true
      return
    }
    let settings: [String: Any] = [
      AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: 44_100, AVNumberOfChannelsKey: 1,
      AVEncoderBitRateKey: 64_000, AVEncoderAudioQualityKey: AVAudioQuality.high.rawValue,
    ]
    do {
      let audio = AVAudioSession.sharedInstance()
      try audio.setCategory(.playAndRecord, mode: .spokenAudio, options: [.defaultToSpeaker, .allowBluetoothHFP])
      try audio.setActive(true)
      let made = try AVAudioRecorder(url: folder.appending(path: UUID().uuidString + ".m4a"), settings: settings)
      made.isMeteringEnabled = true
      guard made.record(forDuration: Self.longest) else { throw CocoaError(.fileWriteUnknown) }
      (recorder, levels, state) = (made, [], .recording)
      if let about { live = Live.recording(about.piece, at: about.before) }
      tick()
      listen()
    } catch {
      failed = true
    }
  }

  func pause() {
    guard state == .recording else { return }
    recorder?.pause()
    state = .paused
    Live.clock(live, running: false, at: (about?.before ?? 0) + (recorder?.currentTime ?? 0))
    level = 0
  }

  func resume() {
    guard state == .paused, recorder?.record() == true else { return }
    state = .recording
    Live.clock(live, running: true, at: (about?.before ?? 0) + (recorder?.currentTime ?? 0))
  }

  /// The part as it stands, or nil when it is too short to keep (under half a second).
  func stop() -> Take? {
    guard let recorder, state != .idle else { return nil }
    let ms = Int((recorder.currentTime * 1000).rounded())
    recorder.stop()
    let file = recorder.url
    end()
    let bytes = (try? file.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0
    guard ms >= 500, bytes > 0 else {
      try? FileManager.default.removeItem(at: file)
      return nil
    }
    return Take(file: file, ms: ms, peaks: Self.peaks(levels), bytes: bytes)
  }

  /// Throw It Away: the part is gone.
  func discard() {
    guard let recorder else { return }
    recorder.stop()
    recorder.deleteRecording()
    end()
  }

  private func end() {
    Live.end(live)
    live = nil
    ticking?.cancel()
    listening?.cancel()
    (recorder, state, seconds, level) = (nil, .idle, 0, 0)
    try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
  }

  private func tick() {
    ticking = Task { [weak self] in
      while !Task.isCancelled {
        try? await Task.sleep(for: .milliseconds(100))
        guard let self, let recorder = self.recorder else { return }
        self.seconds = recorder.currentTime
        guard self.state == .recording else { continue }
        recorder.updateMeters()
        // Decibels to 0–1, the quiet room near 0.
        let loud = max(0, min(1, (Double(recorder.averagePower(forChannel: 0)) + 50) / 50))
        self.level = loud
        self.levels.append(loud * 100)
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
