import AVFoundation
import Foundation

/// A recording made in 10-second pieces as it goes (docs/plans/audio-submissions-plan.md, "A take is saved to the
/// server as it is recorded"). Apple's own writer turns the microphone's sound into AAC in a fragmented MP4: a short
/// head first, then one piece every 10 seconds. The head and the first piece go together as piece 0, so the pieces
/// joined in order are always one whole file that the iPhone and every browser play, however many arrived. The same
/// bytes go into the file on the phone, so a recording the app never finished still plays from what it has.
final class Segmenter: NSObject, AVAssetWriterDelegate, @unchecked Sendable {
  /// One piece: its number from 0, its bytes, and how much sound it holds.
  struct Piece: Sendable, Equatable { let seq: Int, data: Data, ms: Int }

  /// The length of a piece, as the web page sends them (s/take-sync.ts, intervalMs).
  static let interval = 10.0

  private let writer: AVAssetWriter
  private let input: AVAssetWriterInput
  private let queue = DispatchQueue(label: "ca.fullvision.segmenter")
  private let rate: Double
  private var frames: Int64 = 0
  /// Sound handed in that the writer has not taken yet, oldest first, each with the frame it starts at.
  private var waiting: [(sound: Sound, at: Int64)] = []
  private var retrying = false
  private var head = Data()
  private var next = 0
  private var started = false
  private let onPiece: @Sendable (Piece) -> Void
  private var kept: [Piece] = []
  /// The sound in the pieces handed on so far, in milliseconds.
  private var delivered = 0
  private let keepingAll: Bool

  /// `rate` is the microphone's own; the sound is kept at it, mono, 64 kbps. Without `keepingAll` only the last pieces
  /// are held in memory: something else keeps them.
  init(rate: Double, keepingAll: Bool = true, onPiece: @escaping @Sendable (Piece) -> Void) throws {
    self.rate = rate
    self.keepingAll = keepingAll
    self.onPiece = onPiece
    writer = AVAssetWriter(contentType: .mpeg4Movie)
    writer.outputFileTypeProfile = .mpeg4AppleHLS
    writer.preferredOutputSegmentInterval = CMTime(seconds: Self.interval, preferredTimescale: 1)
    writer.initialSegmentStartTime = .zero
    input = AVAssetWriterInput(
      mediaType: .audio,
      outputSettings: [
        AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: rate, AVNumberOfChannelsKey: 1,
        AVEncoderBitRateKey: 64_000,
      ])
    input.expectsMediaDataInRealTime = true
    super.init()
    writer.delegate = self
    guard writer.canAdd(input) else { throw CocoaError(.fileWriteUnknown) }
    writer.add(input)
    guard writer.startWriting() else { throw writer.error ?? CocoaError(.fileWriteUnknown) }
    writer.startSession(atSourceTime: .zero)
    started = true
  }

  /// The pieces made, in order: every one when `keepingAll`, else the last three.
  var made: [Piece] { queue.sync { kept } }

  /// Why the writer stopped taking sound, if it failed.
  var problem: String? {
    queue.sync { writer.status == .failed ? writer.error?.localizedDescription ?? "failed" : nil }
  }

  /// The sound so far, in seconds: what has been handed in, not the wall clock, so a pause leaves no gap.
  var seconds: Double { queue.sync { Double(frames) / rate } }

  /// Sound from the microphone. Only the first channel is kept. Called from the audio thread.
  func append(_ buffer: AVAudioPCMBuffer) {
    guard let mono = Self.mono(buffer) else { return }
    let sound = Sound(buffer: mono)
    queue.async { [self] in
      guard started else { return }
      waiting.append((sound, frames))
      frames += Int64(sound.buffer.frameLength)
      write()
    }
  }

  /// Gives the writer what waits, in order. On a busy phone the writer falls behind and takes no more for a moment:
  /// the sound is held and tried again, never dropped, which left gaps in a recording.
  private func write() {
    while let next = waiting.first, writer.status == .writing, input.isReadyForMoreMediaData {
      waiting.removeFirst()
      if let timed = Self.sample(next.sound.buffer, at: next.at) { input.append(timed) }
    }
    // A writer that has failed or been stopped takes nothing ever again.
    if writer.status != .writing { waiting = [] }
    guard !waiting.isEmpty, !retrying else { return }
    retrying = true
    queue.asyncAfter(deadline: .now() + .milliseconds(20)) { [self] in
      retrying = false
      write()
    }
  }

  /// The last piece is written; resolves once it has been handed on.
  func finish() async {
    await withCheckedContinuation { (done: CheckedContinuation<Void, Never>) in
      queue.async { [self] in
        guard started else { return done.resume() }
        started = false
        close(done)
      }
    }
  }

  /// Ends the file once the writer has taken everything that waits.
  private func close(_ done: CheckedContinuation<Void, Never>) {
    write()
    guard waiting.isEmpty else {
      queue.asyncAfter(deadline: .now() + .milliseconds(20)) { [self] in close(done) }
      return
    }
    input.markAsFinished()
    writer.finishWriting { [self] in queue.async { [self] in handedOn(done, waited: 0) } }
  }

  /// The writer can hand on its last piece after it says it has finished, on a busy Mac or phone (a recording came
  /// out one piece short on CI, Dec 20 2026): finish waits until the pieces hold all the sound, for up to 2 seconds.
  private func handedOn(_ done: CheckedContinuation<Void, Never>, waited: Int) {
    let sound = Int(Double(frames) / rate * 1000)
    guard writer.status == .completed, delivered < sound - 100, waited < 100 else { return done.resume() }
    queue.asyncAfter(deadline: .now() + .milliseconds(20)) { [self] in handedOn(done, waited: waited + 1) }
  }

  /// Stops at once: nothing more is written.
  func cancel() {
    queue.async { [self] in
      guard started else { return }
      started = false
      waiting = []
      writer.cancelWriting()
    }
  }

  func assetWriter(
    _ writer: AVAssetWriter, didOutputSegmentData segmentData: Data, segmentType: AVAssetSegmentType,
    segmentReport: AVAssetSegmentReport?
  ) {
    if segmentType == .initialization {
      head = segmentData
      return
    }
    let ms = segmentReport?.trackReports.first.map { Int(($0.duration.seconds * 1000).rounded()) }
    let data = next == 0 ? head + segmentData : segmentData
    let piece = Piece(seq: next, data: data, ms: max(1, min(15_000, ms ?? Int(Self.interval * 1000))))
    queue.async { [self] in
      kept.append(piece)
      delivered += piece.ms
      // With a take keeping every piece, only the last few are held here, for stop() to make sure of them.
      if !keepingAll, kept.count > 3 { kept.removeFirst() }
    }
    onPiece(piece)
    next += 1
  }

  /// A copy made for the writer's queue alone: nothing else holds it.
  private struct Sound: @unchecked Sendable { let buffer: AVAudioPCMBuffer }

  /// The first channel as its own buffer, in 32-bit floats.
  static func mono(_ buffer: AVAudioPCMBuffer) -> AVAudioPCMBuffer? {
    guard let floats = buffer.floatChannelData,
      let format = AVAudioFormat(
        commonFormat: .pcmFormatFloat32, sampleRate: buffer.format.sampleRate, channels: 1, interleaved: false),
      let out = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: buffer.frameLength),
      let into = out.floatChannelData
    else { return nil }
    out.frameLength = buffer.frameLength
    into[0].update(from: floats[0], count: Int(buffer.frameLength))
    return out
  }

  /// The buffer as the writer takes it, timed by the frames before it.
  static func sample(_ buffer: AVAudioPCMBuffer, at frame: Int64) -> CMSampleBuffer? {
    var format: CMAudioFormatDescription?
    guard
      CMAudioFormatDescriptionCreate(
        allocator: nil, asbd: buffer.format.streamDescription, layoutSize: 0, layout: nil, magicCookieSize: 0,
        magicCookie: nil, extensions: nil, formatDescriptionOut: &format) == noErr
    else { return nil }
    let scale = CMTimeScale(buffer.format.sampleRate)
    var timing = CMSampleTimingInfo(
      duration: CMTime(value: 1, timescale: scale), presentationTimeStamp: CMTime(value: frame, timescale: scale),
      decodeTimeStamp: .invalid)
    var sample: CMSampleBuffer?
    guard
      CMSampleBufferCreate(
        allocator: nil, dataBuffer: nil, dataReady: false, makeDataReadyCallback: nil, refcon: nil,
        formatDescription: format, sampleCount: CMItemCount(buffer.frameLength), sampleTimingEntryCount: 1,
        sampleTimingArray: &timing, sampleSizeEntryCount: 0, sampleSizeArray: nil, sampleBufferOut: &sample) == noErr,
      let sample,
      CMSampleBufferSetDataBufferFromAudioBufferList(
        sample, blockBufferAllocator: nil, blockBufferMemoryAllocator: nil, flags: 0,
        bufferList: buffer.audioBufferList) == noErr
    else { return nil }
    return sample
  }
}
