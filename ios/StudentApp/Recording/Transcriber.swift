import Foundation
import FullVisionKit
import Observation
import StudentAPI

/// A transcript as the student sees it before sending (s/rec-transcript.ts).
struct TranscriptDraft: Equatable {
  let lang: String
  let lines: [RecTranscriptLine]
  var send = false
  /// What Hand In Recording takes: the lines, only when the student chose to send them.
  var sending: RecTranscriptSent? { send && !lines.isEmpty ? RecTranscriptSent(lang: lang, lines: lines) : nil }
}

/// Create Transcript: each part written out by Apple's SpeechAnalyzer on this phone only (as the web page does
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
    guard let locale = await SpeechToText.supported(Locale(identifier: Self.locales[lang] ?? "en-CA")) else {
      return state = .failed("This phone cannot create a transcript in this language.")
    }
    let links = await recording.links()
    var lines: [RecTranscriptLine] = []
    var start = 0
    for (index, part) in recording.parts.enumerated() {
      state = .writing(index + 1, of: recording.parts.count)
      let (from, to) = Recording.span(part)
      if let url = links[part.id], let file = await Self.local(url) {
        do {
          lines += Self.lines(
            try await SpeechToText.words(file, locale), part: part.id, from: from, to: to, start: start)
        } catch {
          return state = .failed("The transcript could not be created. Try again in a moment.")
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

  /// Words into lines across the whole recording, as the server takes them.
  static func lines(_ words: [HeardWord], part: String, from: Int, to: Int, start: Int) -> [RecTranscriptLine] {
    SpeechToText.lines(words, part: part, from: from, to: to, start: start).map {
      RecTranscriptLine(at: $0.at, part: $0.part, text: $0.text)
    }
  }
}
