import AVFoundation
import Foundation
import Observation
import Speech
import TeacherKit

/// Writes out a recording on this Mac, with Apple's own speech models: neither the sound nor the words go anywhere. One is
/// made at a time, whoever's page is open, and is kept for the student it was begun for (data-api/transcripts.ts).
@MainActor @Observable
final class TranscriptMaker {
  struct Ask {
    let cell: Door.Cell
    let parts: [Door.RecordingPart]
    let language: Door.Language
    let isFirst: Bool
  }

  struct Making {
    let cell: Door.Cell
    /// "Writing Out Opening", and "Part 1 of 2". Nil while it gets ready.
    var shown: Rules.MakingShown?
    /// How much of the language has come, from 0 to 1, the first time on this Mac.
    var ready = 0.0
  }

  static let shared = TranscriptMaker()
  private(set) var now: Making?
  /// Why the last one couldn't be made or saved, and whose it was.
  private(set) var said: (cell: Door.Cell, words: String)?
  @ObservationIgnored private var work: Task<Void, Never>?

  /// The failures shared/transcribe.ts has words for.
  private enum Failure: String, Error { case audio, unsupported, failed }

  /// `done`: once the teacher's own is there to show.
  func make(_ ask: Ask, _ door: Door, done: @escaping () -> Void) {
    guard now == nil else { return }
    let cell = ask.cell
    (now, said) = (Making(cell: cell), nil)
    work = Task {
      do {
        let lines = try await write(ask, door)
        try Task.checkCancellation()
        let words = (try? await door.keepTranscript(cell, language: ask.language, lines: lines)) ?? ""
        if !words.isEmpty { said = (cell, words) }
        done()
      } catch is CancellationError {
        // Stopped: nothing is kept, and nothing is said.
      } catch {
        let code = (error as? Failure ?? .failed).rawValue
        said = (cell, (try? await door.transcriptFailed(code)) ?? "")
      }
      now = nil
    }
  }

  func stop() {
    work?.cancel()
    now = nil
  }

  private func write(_ ask: Ask, _ door: Door) async throws -> [Door.TranscriptLine] {
    let (parts, language) = (ask.parts, ask.language)
    let locale = Locale(identifier: language == .zh ? "zh-CN" : language.rawValue)
    guard SpeechTranscriber.isAvailable, let spoken = await SpeechTranscriber.supportedLocale(equivalentTo: locale)
    else { throw Failure.unsupported }
    try await fetch(spoken)
    let stretches = try JSONDecoder().decode(
      Stretches.self, from: Data(try await door.readSound(ask.cell, isFirst: ask.isFirst).utf8)
    ).segments
    var lines: [Door.TranscriptLine] = []
    for (place, part) in parts.enumerated() {
      try Task.checkCancellation()
      now?.shown = try? await door.rules.writingOut(parts, number: Double(place + 1))
      let file = try await sound(of: part, ask.cell, isFirst: ask.isFirst, door)
      defer { try? FileManager.default.removeItem(at: file) }
      let words = try await Self.words(file, spoken)
      for own in stretches where own.part.id == part.id.rawValue { lines += Self.lines(words, own) }
    }
    return lines
  }

  /// Which of each part's file plays, and where that is in the whole.
  private struct Stretches: Decodable {
    struct Part: Decodable { let id: String }
    struct Stretch: Decodable {
      let part: Part
      let from, to, offset: Double
    }
    let segments: [Stretch]
  }

  private func fetch(_ locale: Locale) async throws {
    let module = SpeechTranscriber(locale: locale, preset: .transcription)
    guard let coming = try await AssetInventory.assetInstallationRequest(supporting: [module]) else { return }
    let watching = Task {
      while !Task.isCancelled {
        now?.ready = coming.progress.fractionCompleted
        try await Task.sleep(for: .milliseconds(200))
      }
    }
    defer { watching.cancel() }
    try await coming.downloadAndInstall()
  }

  private func sound(of part: Door.RecordingPart, _ cell: Door.Cell, isFirst: Bool, _ door: Door) async throws -> URL {
    guard let address = (try? await door.openSound(cell, isFirst: isFirst, partId: part.id)) ?? nil,
      let data = door.take(address)
    else { throw Failure.audio }
    try? await door.letSoundGo(address)
    let kind =
      data.starts(with: Data("RIFF".utf8)) ? "wav" : data.dropFirst(4).starts(with: Data("ftyp".utf8)) ? "m4a" : "webm"
    let file = URL.temporaryDirectory.appending(path: "\(UUID().uuidString).\(kind)")
    try data.write(to: file)
    return file
  }

  private struct Word: Sendable {
    let text: String
    let (begin, end): (Double, Double)
  }

  nonisolated private static func words(_ url: URL, _ locale: Locale) async throws -> [Word] {
    let module = SpeechTranscriber(
      locale: locale, transcriptionOptions: [], reportingOptions: [], attributeOptions: [.audioTimeRange])
    guard let file = try? AVAudioFile(forReading: url) else { throw Failure.audio }
    let heard = Task {
      var words: [Word] = []
      for try await result in module.results {
        for run in result.text.runs {
          let text = String(result.text[run.range].characters).trimmingCharacters(in: .whitespacesAndNewlines)
          guard let range = run.audioTimeRange, !text.isEmpty else { continue }
          words.append(Word(text: text, begin: range.start.seconds * 1000, end: range.end.seconds * 1000))
        }
      }
      return words
    }
    let analyzer = SpeechAnalyzer(modules: [module])
    if let last = try await analyzer.analyzeSequence(from: file) {
      try await analyzer.finalizeAndFinish(through: last)
    } else {
      await analyzer.cancelAndFinishNow()
    }
    return try await heard.value
  }

  /// Words into lines: a new one after a sentence's end, a pause of a second, or 14 words. Only what plays counts.
  private static func lines(_ words: [Word], _ own: Stretches.Stretch) -> [Door.TranscriptLine] {
    var lines: [Door.TranscriptLine] = []
    var text: [String] = []
    var (at, last) = (0.0, 0.0)
    func end() {
      guard !text.isEmpty else { return }
      lines.append(
        Door.TranscriptLine(at: at, part: Door.SoundPartId(rawValue: own.part.id), text: text.joined(separator: " ")))
      text = []
    }
    for word in words where word.begin >= own.from && word.begin < own.to {
      let isDone = text.last?.last.map { ".?!".contains($0) } == true
      if text.count >= 14 || word.begin - last > 1000 || isDone { end() }
      if text.isEmpty { at = (own.offset + word.begin - own.from).rounded() }
      text.append(word.text)
      last = word.end
    }
    end()
    return lines
  }
}
