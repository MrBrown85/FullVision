import AVFoundation

/// The microphone's sound as AAC packets, made before Apple's file writer sees it. A writer left to do both encodes on
/// one thread while it cuts pieces on another, and crashed or gave the last piece twice (Dec 20 2026); handed finished
/// packets it does neither.
final class AACEncoder {
  static let framesPerPacket: Int64 = 1024

  /// What the writer is told the packets are.
  let format: CMAudioFormatDescription
  private let converter: AVAudioConverter
  private let output: AVAudioFormat
  private let scale: CMTimeScale
  private var packets: Int64 = 0

  /// Mono at `rate`, at 64 kbps, or the most a slower microphone (a Bluetooth headset's 16 kHz) allows.
  init(rate: Double, bitRate: Int = 64_000) throws {
    var aac = AudioStreamBasicDescription(
      mSampleRate: rate, mFormatID: kAudioFormatMPEG4AAC, mFormatFlags: 0, mBytesPerPacket: 0,
      mFramesPerPacket: UInt32(Self.framesPerPacket), mBytesPerFrame: 0, mChannelsPerFrame: 1, mBitsPerChannel: 0,
      mReserved: 0)
    guard
      let input = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: rate, channels: 1, interleaved: false),
      let output = AVAudioFormat(streamDescription: &aac), let converter = AVAudioConverter(from: input, to: output)
    else { throw CocoaError(.fileWriteUnknown) }
    let allowed = converter.applicableEncodeBitRates?.map(\.intValue) ?? []
    converter.bitRate = allowed.filter { $0 <= bitRate }.max() ?? converter.bitRate
    var described: CMAudioFormatDescription?
    let status = (converter.magicCookie ?? Data()).withUnsafeBytes { cookie in
      CMAudioFormatDescriptionCreate(
        allocator: nil, asbd: &aac, layoutSize: 0, layout: nil, magicCookieSize: cookie.count,
        magicCookie: cookie.baseAddress, extensions: nil, formatDescriptionOut: &described)
    }
    guard status == noErr, let described else { throw CocoaError(.fileWriteUnknown) }
    (format, scale) = (described, CMTimeScale(rate))
    (self.converter, self.output) = (converter, output)
  }

  /// The packets this sound completes, timed; with nil, the ones still held at the end.
  func encode(_ sound: AVAudioPCMBuffer?) -> [CMSampleBuffer] {
    let feed = Feed(sound)
    var made: [CMSampleBuffer] = []
    while true {
      let into = AVAudioCompressedBuffer(
        format: output, packetCapacity: 16, maximumPacketSize: converter.maximumOutputPacketSize)
      let status = converter.convert(to: into, error: nil) { _, state in feed.next(state) }
      if into.packetCount > 0, let sample = timed(into) { made.append(sample) }
      if status != .haveData { return made }
    }
  }

  /// Hands the converter its sound once. The converter asks for it during convert(), on the same thread.
  private final class Feed: @unchecked Sendable {
    private let sound: AVAudioPCMBuffer?
    private var given = false
    init(_ sound: AVAudioPCMBuffer?) { self.sound = sound }

    func next(_ state: UnsafeMutablePointer<AVAudioConverterInputStatus>) -> AVAudioBuffer? {
      guard let sound, !given else {
        state.pointee = sound == nil ? .endOfStream : .noDataNow
        return nil
      }
      given = true
      state.pointee = .haveData
      return sound
    }
  }

  private func timed(_ into: AVAudioCompressedBuffer) -> CMSampleBuffer? {
    let size = Int(into.byteLength)
    var block: CMBlockBuffer?
    var sample: CMSampleBuffer?
    guard
      CMBlockBufferCreateWithMemoryBlock(
        allocator: nil, memoryBlock: nil, blockLength: size, blockAllocator: nil, customBlockSource: nil,
        offsetToData: 0, dataLength: size, flags: 0, blockBufferOut: &block) == noErr, let block,
      CMBlockBufferReplaceDataBytes(
        with: into.data, blockBuffer: block, offsetIntoDestination: 0, dataLength: size) == noErr,
      CMAudioSampleBufferCreateReadyWithPacketDescriptions(
        allocator: nil, dataBuffer: block, formatDescription: format, sampleCount: CMItemCount(into.packetCount),
        presentationTimeStamp: CMTime(value: packets * Self.framesPerPacket, timescale: scale),
        packetDescriptions: into.packetDescriptions, sampleBufferOut: &sample) == noErr, let sample
    else { return nil }
    if packets == 0 {
      // AAC starts with a moment of silence of its own, which a player skips when told.
      let lead = CMTime(value: CMTimeValue(converter.primeInfo.leadingFrames), timescale: scale)
      CMSetAttachment(
        sample, key: kCMSampleBufferAttachmentKey_TrimDurationAtStart,
        value: CMTimeCopyAsDictionary(lead, allocator: nil), attachmentMode: kCMAttachmentMode_ShouldPropagate)
    }
    packets += Int64(into.packetCount)
    return sample
  }
}
