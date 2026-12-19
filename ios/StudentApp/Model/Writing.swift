import FullVisionKit
import Observation
import StudentAPI
import SwiftUI

/// A student's typed work for one piece. The draft is the server's: it is saved a moment after typing stops, and at
/// least every few seconds while it goes on, and is never kept on the device (s/writing.ts).
///
/// The editor (HandIn/RichEditor.swift) edits it as Apple's rich text, through RichText: headings, bold, lists and tables,
/// as on the web page. `text` is the same writing as plain paragraphs.
@MainActor @Observable
final class Writing {
  enum Status { case opening, unopened, saved, saving, unsaved }
  static let most = 60_000

  private(set) var status = Status.opening
  private(set) var body = WritingBody(v: 1, blocks: [])
  private(set) var rev = 0
  private(set) var message: String?
  /// Another device's draft, when both have words the other has not.
  private(set) var other: Draft?
  /// The writing as plain paragraphs.
  var text = "" { didSet { if text != oldValue, !settingText { edit(WritingBody(plain: text)) } } }
  /// Goes up each time the writing is put on the screen from elsewhere (opened, the other device's, handed in).
  private(set) var shown = 0
  /// The Word file the writing came from, sent to the teacher with it (s/send-word-keep.ts).
  private(set) var original: Data?

  private let server: any StudentServer, me: SignedIn, piece: String, revising: Bool
  private let idle: Duration, longest: Duration
  private var saved = WritingBody(v: 1, blocks: [])
  private var settingText = false
  private var later: Task<Void, Never>?
  private var unsavedSince: ContinuousClock.Instant?
  private var going: Task<Void, Never>?

  init(
    server: any StudentServer, me: SignedIn, piece: String, revising: Bool, idle: Duration = .seconds(1.5),
    longest: Duration = .seconds(5)
  ) {
    (self.server, self.me, self.piece, self.revising, self.idle, self.longest) = (
      server, me, piece, revising, idle, longest
    )
  }

  var hasWords: Bool { !body.words.isEmpty }
  var count: Int { body.words.unicodeScalars.count }
  var isUnsaved: Bool { body != saved }

  /// The draft, or for a revision with none yet, the writing handed in before.
  func open() async {
    guard status == .opening || status == .unopened else { return }
    status = .opening
    do throws(Refusal) {
      let reply = try await server.writing(piece, me)
      if let draft = reply.draft {
        take(draft)
      } else if revising, let sent = reply.sent.first {
        show(sent.body)
        await save()
      } else {
        status = .saved
      }
    } catch {
      status = .unopened
    }
  }

  private func take(_ draft: Draft) {
    (rev, saved, other) = (draft.rev, draft.body, nil)
    show(draft.body)
    status = .saved
  }

  private func show(_ body: WritingBody) {
    self.body = body
    shown += 1
    settingText = true
    text = body.plain ?? ""
    settingText = false
  }

  /// A Word file's writing in place of what is here, saved a moment later, with what did not come across.
  func bringIn(_ word: WordFile.Read) {
    edit(word.body)
    original = word.file
    shown += 1
    if let left = word.left { message = left + " Add them as photos if your teacher needs them." }
  }

  /// What the student changed, saved a moment later.
  func edit(_ body: WritingBody) {
    guard body != self.body else { return }
    self.body = body
    message = count > Self.most ? "Your writing is too long to save. It can be 60,000 characters at most." : nil
    let now = ContinuousClock.now
    let since = unsavedSince ?? now
    unsavedSince = since
    saveSoon(after: min(idle, max(.zero, longest - (now - since))))
  }

  private func saveSoon(after wait: Duration) {
    later?.cancel()
    later = Task { [weak self] in
      try? await Task.sleep(for: wait)
      if !Task.isCancelled { await self?.save() }
    }
  }

  /// Saves what is unsaved, and waits for it. One save goes at a time: what was typed meanwhile goes after it.
  func save() async {
    if let going { await going.value }
    guard isUnsaved, other == nil, count <= Self.most, status != .opening || revising else { return }
    later?.cancel()
    let saving = Task { await send(body) }
    going = saving
    await saving.value
    going = nil
  }

  private func send(_ body: WritingBody) async {
    unsavedSince = nil
    status = .saving
    do throws(Refusal) {
      rev = try await server.save(body, over: rev, for: piece, me)
      saved = body
      status = isUnsaved ? .unsaved : .saved
      if isUnsaved { saveSoon(after: idle) }
    } catch {
      status = .unsaved
      switch error.code {
      case "changed":
        let theirs = error.draft ?? Draft(body: WritingBody(v: 1, blocks: []), rev: 0)
        if self.body == saved { take(theirs) } else { other = theirs }
      case "network", "server", "too_many": saveSoon(after: .seconds(error.wait ?? 5))
      case "too_long": message = "Your writing is too long to save. It can be 60,000 characters at most."
      default: message = error.handInWords
      }
    }
  }

  func keepThisOne() async {
    guard let other else { return }
    rev = other.rev
    self.other = nil
    await save()
  }
  func useTheOther() { if let other { take(other) } }

  /// Handed in: the draft went with it.
  func handedIn() {
    later?.cancel()
    (rev, saved, original) = (0, WritingBody(v: 1, blocks: []), nil)
    show(saved)
  }
  func stop() { later?.cancel() }
}

extension WritingBody {
  /// Each line a paragraph. A tab becomes spaces, and nothing else that cannot be seen is kept.
  init(plain text: String) {
    let lines =
      text.isEmpty
      ? []
      : text.replacing("\r\n", with: "\n").replacing("\t", with: "    ").split(
        separator: "\n", omittingEmptySubsequences: false)
    self.init(
      v: 1,
      blocks: lines.map { line in
        let words = String(line.unicodeScalars.filter { $0.properties.generalCategory != .control })
        return WritingBlock(t: "p", c: words.isEmpty ? [] : [WritingRun(x: words)])
      })
  }

  /// Its words, when they are all there is to it.
  var plain: String? {
    let bare = blocks.allSatisfy { block in block.t == "p" && (block.c ?? []).allSatisfy { $0 == WritingRun(x: $0.x) } }
    return bare ? blocks.map { ($0.c ?? []).map(\.x).joined() }.joined(separator: "\n") : nil
  }

  /// All its words, trimmed.
  var words: String {
    lines.map { String($0.characters) }.joined(separator: "\n").trimmingCharacters(in: .whitespacesAndNewlines)
  }

  /// To read: each paragraph, item and row as it looks.
  var lines: [AttributedString] {
    blocks.flatMap { block -> [AttributedString] in
      if let items = block.items {
        return items.enumerated().map { at, item in
          let indent = String(repeating: "    ", count: item.lvl ?? 0)
          return AttributedString(indent + (block.t == "ol" ? "\(at + 1). " : "• ")) + Self.drawn(item.c)
        }
      }
      if let rows = block.rows {
        return rows.map { row in
          row.enumerated().reduce(into: AttributedString()) { line, cell in
            if cell.offset > 0 { line += AttributedString("  |  ") }
            line += Self.drawn(cell.element.c)
          }
        }
      }
      var line = Self.drawn(block.c ?? [])
      if block.t == "h1" { line.font = .title2.bold() }
      if block.t == "h2" { line.font = .headline }
      return [line]
    }
  }

  private static func drawn(_ runs: [WritingRun]) -> AttributedString {
    runs.reduce(into: AttributedString()) { line, run in
      var words = AttributedString(run.x)
      var look: InlinePresentationIntent = []
      if run.b == true { look.insert(.stronglyEmphasized) }
      if run.i == true { look.insert(.emphasized) }
      if !look.isEmpty { words.inlinePresentationIntent = look }
      if run.u == true { words.underlineStyle = .single }
      if run.sup == true || run.sub == true {
        words.font = .caption
        words.baselineOffset = run.sup == true ? 6 : -4
      }
      let tints: [String: UInt32] = ["y": 0xFFF3A3, "g": 0xC9F0CF, "b": 0xCFE4FF, "p": 0xFFD6E7]
      if let tint = run.h.flatMap({ tints[$0] }) { words.backgroundColor = Color(hex: tint) }
      if let link = run.a.flatMap(URL.init(string:)) { words.link = link }
      line += words
    }
  }
}
