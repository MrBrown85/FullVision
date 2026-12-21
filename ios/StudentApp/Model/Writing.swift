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
        show(WritingBody(sent.body))
        await save()
      } else {
        status = .saved
      }
    } catch {
      status = .unopened
    }
  }

  private func take(_ draft: Draft) {
    (rev, saved, other) = (draft.rev, draft.writing, nil)
    show(draft.writing)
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
    // Several can be waiting (slow Wi-Fi, a student typing on): each waits its turn, or two would go with the same rev
    // and the student's own draft would come back as another device's.
    while let going { await going.value }
    guard isUnsaved, other == nil, count <= Self.most, status != .opening || revising else { return }
    later?.cancel()
    // The save clears itself before it ends, so a waiter never finds a finished one still there.
    going = Task {
      await send(body)
      going = nil
    }
    await going?.value
  }

  private func send(_ body: WritingBody) async {
    unsavedSince = nil
    status = .saving
    do throws(Refusal) {
      rev = try await server.save(body.wire, over: rev, for: piece, me)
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

extension Writing: WritingDraft {}
