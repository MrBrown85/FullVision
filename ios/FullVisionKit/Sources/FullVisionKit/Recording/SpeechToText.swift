import AVFoundation
import Foundation
import Speech

/// The file's sound, handed to the converter once.
private final class Given: @unchecked Sendable {
  var buffer: AVAudioPCMBuffer?
  init(_ buffer: AVAudioPCMBuffer) { self.buffer = buffer }
}

/// One word heard, and when it starts and ends in ms into its file.
public struct HeardWord: Sendable {
  public let text: String, begin: Int, end: Int

  public init(text: String, begin: Int, end: Int) { (self.text, self.begin, self.end) = (text, begin, end) }
}

/// One line of a transcript: when it starts across the whole recording, the part it is in, and its words.
public struct TranscriptLine: Equatable, Sendable {
  public let at: Int
  public let part: String
  public let text: String

  public init(at: Int, part: String, text: String) { (self.at, self.part, self.text) = (at, part, text) }
}

/// Apple's SpeechAnalyzer, which runs on the phone only: no sound or words go to Apple or anyone else.
public enum SpeechToText {
  /// The newer SpeechTranscriber where the phone has it, else DictationTranscriber: both are Apple's, on the phone.
  nonisolated public static func supported(_ locale: Locale) async -> Locale? {
    SpeechTranscriber.isAvailable
      ? await SpeechTranscriber.supportedLocale(equivalentTo: locale)
      : await DictationTranscriber.supportedLocale(equivalentTo: locale)
  }

  /// Each word and when it starts and ends, in ms into the file.
  nonisolated public static func words(_ file: URL, _ locale: Locale) async throws -> [HeardWord] {
    if SpeechTranscriber.isAvailable {
      let module = SpeechTranscriber(
        locale: locale, transcriptionOptions: [], reportingOptions: [], attributeOptions: [.audioTimeRange])
      return try await analyze(file, locale, module) { try await collect(module.results.map(\.text)) }
    }
    let module = DictationTranscriber(locale: locale, preset: .timeIndexedLongDictation)
    return try await analyze(file, locale, module) { try await collect(module.results.map(\.text)) }
  }

  /// The language's model is the phone's to keep: reserved for FullVision, then fetched from Apple if it isn't there.
  nonisolated private static func analyze(
    _ file: URL, _ locale: Locale, _ module: any SpeechModule,
    collect: @escaping @Sendable () async throws -> [HeardWord]
  ) async throws -> [HeardWord] {
    try await AssetInventory.reserve(locale: locale)
    if let install = try await AssetInventory.assetInstallationRequest(supporting: [module]) {
      try await install.downloadAndInstall()
    }
    // Speech models listen at 16 kHz, one channel, when the analyzer doesn't say.
    guard
      let format = await SpeechAnalyzer.bestAvailableAudioFormat(compatibleWith: [module])
        ?? AVAudioFormat(commonFormat: .pcmFormatInt16, sampleRate: 16_000, channels: 1, interleaved: true)
    else { throw CocoaError(.featureUnsupported) }
    let (input, feed) = AsyncStream.makeStream(of: AnalyzerInput.self)
    feed.yield(AnalyzerInput(buffer: try convert(file, to: format)))
    feed.finish()
    let heard = Task { try await collect() }
    let analyzer = SpeechAnalyzer(modules: [module])
    try await analyzer.start(inputSequence: input)
    try await analyzer.finalizeAndFinishThroughEndOfInput()
    return try await heard.value
  }

  /// The whole file in the format the model listens in: a recording is minutes long, so it fits in memory.
  nonisolated private static func convert(_ url: URL, to format: AVAudioFormat) throws -> AVAudioPCMBuffer {
    let file = try AVAudioFile(forReading: url)
    let from = file.processingFormat
    guard let source = AVAudioPCMBuffer(pcmFormat: from, frameCapacity: AVAudioFrameCount(file.length)),
      let converter = AVAudioConverter(from: from, to: format),
      let out = AVAudioPCMBuffer(
        pcmFormat: format,
        frameCapacity: AVAudioFrameCount(Double(file.length) * format.sampleRate / from.sampleRate) + 4096)
    else { throw CocoaError(.featureUnsupported) }
    try file.read(into: source)
    let given = Given(source)
    var problem: NSError?
    converter.convert(to: out, error: &problem) { _, status in
      guard let buffer = given.buffer else {
        status.pointee = .endOfStream
        return nil
      }
      given.buffer = nil
      status.pointee = .haveData
      return buffer
    }
    if let problem { throw problem }
    return out
  }

  nonisolated private static func collect(_ texts: some AsyncSequence<AttributedString, any Error>) async throws
    -> [HeardWord]
  {
    var words: [HeardWord] = []
    for try await text in texts {
      for run in text.runs {
        guard let range = run.audioTimeRange else { continue }
        let word = String(text[run.range].characters).trimmingCharacters(in: .whitespacesAndNewlines)
        if word.isEmpty { continue }
        words.append(HeardWord(text: word, begin: Int(range.start.seconds * 1000), end: Int(range.end.seconds * 1000)))
      }
    }
    return words
  }

  /// Words into lines: a new line after a sentence's end, a pause of a second, or 14 words. Only what is kept counts,
  /// and each line's time is across the whole recording.
  public static func lines(_ words: [HeardWord], part: String, from: Int, to: Int, start: Int) -> [TranscriptLine] {
    var lines: [TranscriptLine] = []
    var text: [String] = []
    var at = 0
    var last = 0
    for heard in words where heard.begin >= from && heard.begin < to {
      let (word, begin, end) = (heard.text, heard.begin, heard.end)
      let breaks = text.count >= 14 || begin - last > 1000 || (text.last?.last.map { ".?!".contains($0) } ?? false)
      if !text.isEmpty, breaks {
        lines.append(TranscriptLine(at: at, part: part, text: text.joined(separator: " ")))
        text = []
      }
      if text.isEmpty { at = start + begin - from }
      text.append(word)
      last = end
    }
    if !text.isEmpty { lines.append(TranscriptLine(at: at, part: part, text: text.joined(separator: " "))) }
    return lines
  }
}
