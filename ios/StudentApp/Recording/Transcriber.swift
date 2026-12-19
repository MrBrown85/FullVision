import AVFoundation
import Foundation
import Observation
import Speech
import StudentAPI

/// The file's sound, handed to the converter once.
private final class Given: @unchecked Sendable {
  var buffer: AVAudioPCMBuffer?
  init(_ buffer: AVAudioPCMBuffer) { self.buffer = buffer }
}

/// One word heard, and when it starts and ends in ms into its file.
struct HeardWord: Sendable {
  let text: String, begin: Int, end: Int
}

/// A transcript as the student sees it before sending (s/rec-transcript.ts).
struct TranscriptDraft: Equatable {
  let lang: String
  let lines: [RecTranscriptLine]
  var send = false
  /// What Send Recording takes: the lines, only when the student chose to send them.
  var sending: RecTranscriptSent? { send && !lines.isEmpty ? RecTranscriptSent(lang: lang, lines: lines) : nil }
}

/// Check With a Transcript: each part written out by Apple's SpeechAnalyzer on this phone only (as the web page does
/// it on the device, s/rec-transcript-run.ts). A part's file from the server is fetched to the phone first.
@MainActor @Observable
final class Transcriber {
  enum State: Equatable { case idle, writing(Int, of: Int), failed(String) }

  /// The web page's languages (s/rec-transcript-model.ts), the class's own first.
  static let languages = [("en", "English"), ("fr", "French"), ("pa", "Punjabi"), ("es", "Spanish"), ("zh", "Chinese")]
  static func language(forClass name: String) -> String {
    name.contains(/(?i)fran[cç]ais|french|immersion|\bfi\b/) ? "fr" : "en"
  }
  private static let locales = ["en": "en-CA", "fr": "fr-CA", "pa": "pa-IN", "es": "es-ES", "zh": "zh-CN"]

  private(set) var state = State.idle

  /// Apple's SpeechAnalyzer, which runs on the phone only: no sound or words go to Apple or anyone else. The language's
  /// model is fetched once from Apple if the phone doesn't have it.
  func run(_ recording: Recording, lang: String) async {
    guard let locale = await Self.supported(Locale(identifier: Self.locales[lang] ?? "en-CA")) else {
      return state = .failed("This phone can’t write out this language.")
    }
    let links = await recording.links()
    var lines: [RecTranscriptLine] = []
    var start = 0
    for (index, part) in recording.parts.enumerated() {
      state = .writing(index + 1, of: recording.parts.count)
      let (from, to) = Recording.span(part)
      if let url = links[part.id], let file = await Self.local(url) {
        do {
          lines += Self.lines(try await Self.words(file, locale), part: part.id, from: from, to: to, start: start)
        } catch {
          return state = .failed("Your recording couldn’t be written out. Try again in a moment.")
        }
      }
      start += to - from
    }
    recording.transcript = TranscriptDraft(lang: lang, lines: lines)
    state = .idle
  }

  /// A file on the phone: the server's minute-long link fetched to a temporary file.
  private static func local(_ url: URL) async -> URL? {
    if url.isFileURL { return url }
    guard let (downloaded, _) = try? await URLSession.shared.download(from: url) else { return nil }
    let named = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString + ".m4a")
    return (try? FileManager.default.moveItem(at: downloaded, to: named)) != nil ? named : nil
  }

  /// The newer SpeechTranscriber where the phone has it, else DictationTranscriber: both are Apple's, on the phone.
  nonisolated private static func supported(_ locale: Locale) async -> Locale? {
    SpeechTranscriber.isAvailable
      ? await SpeechTranscriber.supportedLocale(equivalentTo: locale)
      : await DictationTranscriber.supportedLocale(equivalentTo: locale)
  }

  /// Each word and when it starts and ends, in ms into the file.
  nonisolated static func words(_ file: URL, _ locale: Locale) async throws -> [HeardWord] {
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
  static func lines(_ words: [HeardWord], part: String, from: Int, to: Int, start: Int) -> [RecTranscriptLine] {
    var lines: [RecTranscriptLine] = []
    var text: [String] = []
    var at = 0
    var last = 0
    for heard in words where heard.begin >= from && heard.begin < to {
      let (word, begin, end) = (heard.text, heard.begin, heard.end)
      let breaks = text.count >= 14 || begin - last > 1000 || (text.last?.last.map { ".?!".contains($0) } ?? false)
      if !text.isEmpty, breaks {
        lines.append(RecTranscriptLine(at: at, part: part, text: text.joined(separator: " ")))
        text = []
      }
      if text.isEmpty { at = start + begin - from }
      text.append(word)
      last = end
    }
    if !text.isEmpty { lines.append(RecTranscriptLine(at: at, part: part, text: text.joined(separator: " "))) }
    return lines
  }
}
