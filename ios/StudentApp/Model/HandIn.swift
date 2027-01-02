import FullVisionKit
import Observation
import StudentAPI
import UIKit

/// One piece of work on its way in: the pages, the writing and the note, then start, put each page up, finish
/// (s/send.ts). Every try of one hand-in carries the same request, so a lost answer never hands it in twice.
@MainActor @Observable
final class HandIn: Identifiable {
  enum Step: Equatable {
    case check, sending
    /// No connection. It goes by itself when there is one.
    case waiting
    case pageFailed(Int)
    /// The server holds a send for two hours from its first start. Said only when a second one ran out too.
    case expired
    case done(Date)
  }
  static let noteRoom = 1000

  let piece: String, title: String, way: Way
  let writing: Writing?
  private(set) var step = Step.check
  private(set) var pages: [WorkPage] = []
  /// What was said last. The writing's own message, said when it stopped a Hand In, goes when the writing's does.
  private(set) var message: String? {
    get { isWritings && writing?.message != said ? nil : said }
    set { (said, isWritings) = (newValue, false) }
  }
  private var said: String?
  private var isWritings = false
  private(set) var isReading = false
  /// How many pages fit; fewer where the teacher has added some.
  private(set) var room = 30
  private(set) var finishBy: Date?
  /// A PowerPoint, Excel, Keynote or Numbers file, handed in on its own as it is (AloneFile.swift).
  private(set) var alone: AloneFile?
  var note = "" { didSet { if note.unicodeScalars.count > Self.noteRoom { note = note.fitting(Self.noteRoom) } } }
  /// Did You Do It?, on Your Plan From Last Time (s/send-note.ts, planAsk): yes, partly, no, or not answered.
  var followed: String?

  private let server: any StudentServer, me: SignedIn
  private let outbox: Outbox?
  /// The session is over, or what is in has changed.
  private let ended: (Refusal) -> Void, changed: () async -> Void
  private var request: String?
  private var submission: String?
  private var sentNote = ""
  /// The draft that goes with this send.
  private var keptDraft: Int?
  private var isStopped = false
  /// Sending, on the Lock Screen and in the Dynamic Island.
  private var live: String?

  init(
    piece: String, title: String, way: Way, writes: Bool, server: any StudentServer, me: SignedIn, outbox: Outbox?,
    ended: @escaping (Refusal) -> Void, changed: @escaping () async -> Void
  ) {
    (self.piece, self.title, self.way, self.server, self.me) = (piece, title, way, server, me)
    (self.outbox, self.ended, self.changed) = (outbox, ended, changed)
    writing = writes ? Writing(server: server, me: me, piece: piece, revising: way == .revision) : nil
  }

  /// Work that was on its way when the app closed.
  func pickUp(_ kept: Outbox.Kept, _ pages: [WorkPage]) {
    (request, submission, finishBy) = (kept.request, kept.submission, kept.finishBy)
    (note, sentNote, keptDraft, self.pages) = (kept.note, kept.note, kept.draft, pages)
    followed = kept.followed
  }

  var hasSomething: Bool { alone != nil || !pages.isEmpty || writing?.hasWords == true || keptDraft != nil }
  var isEmpty: Bool { !hasSomething && note.isEmpty }
  var isFull: Bool { pages.count >= room }
  var isUnderWay: Bool { step != .check }
  var upCount: Int { pages.filter(\.isUp).count }

  // MARK: The pages

  /// Photos and PDFs, in the order chosen. One that cannot be used is left out, and the message says so. A photo is
  /// squared up to the page in it unless it came from the document camera, which has done that already.
  func add(_ files: [Data], straightening: Bool = true) async {
    guard step == .check, !files.isEmpty else { return }
    isReading = true
    message = nil
    for file in files {
      let read = await Task.detached { () -> Result<[WorkPage], Unreadable> in
        do throws(Unreadable) {
          return .success(try WorkPage.pages(ofFile: file, straightening: straightening))
        } catch {
          return .failure(error)
        }
      }.value
      switch read {
      case .success(let more):
        if pages.count + more.count > room { message = "The limit is \(room) pages." }
        pages += more.prefix(room - min(room, pages.count))
      case .failure(.tooLarge): message = "This PDF is too large. The limit is 20 MB."
      case .failure(.tooManyPages): message = "The limit for a PDF is 20 pages."
      case .failure(.unsupported): message = "This file cannot be used. Choose another photo."
      }
    }
    isReading = false
  }
  /// Some of what was chosen never arrived from Photos or Files.
  func couldNotRead() { message = "This file cannot be used. Choose another photo." }

  func remove(_ page: WorkPage) {
    pages.removeAll { $0.id == page.id }
    if case .pageFailed = step { step = .check }
  }
  /// Use Original Photo: a page squared up by mistake goes back to the photo as it was, in the same place.
  func useWhole(_ page: WorkPage) {
    guard let at = pages.firstIndex(where: { $0.id == page.id }), let whole = page.whole.first else { return }
    pages[at] = whole
  }
  func move(_ page: WorkPage, by steps: Int) {
    guard let at = pages.firstIndex(where: { $0.id == page.id }), pages.indices.contains(at + steps) else { return }
    pages.swapAt(at, at + steps)
  }

  // MARK: Handing in

  /// Hand In, or the same again.
  func go() async {
    guard step != .sending, hasSomething, !isReading, !isStopped else { return }
    message = nil
    if let alone { await go(alone) } else { await send() }
  }

  /// `again`: a send the server has let go of starts over by itself, once.
  private func send(again: Bool = true) async {
    if let writing, writing.hasWords {
      step = .sending
      await writing.save()
      guard !writing.isUnsaved else {
        step = .check
        message =
          writing.message ?? (writing.other == nil ? Refusal().words : Refusal(code: "draft_changed").handInWords)
        isWritings = writing.message != nil
        return
      }
      keptDraft = writing.rev
    }
    // A page added, or a note changed, after the server named this send: a new send. One only taken out is the same.
    let named = pages.contains { $0.file != nil }
    if request == nil || named && (pages.contains { $0.file == nil } || note != sentNote) { renew() }
    step = .sending
    sentNote = note
    keep()
    if live == nil { live = Live.sending(title, pages: pages.count) }
    let held = HeldOpen()
    defer { held.end() }
    do throws(Refusal) {
      let at = try await handIn(again: true)
      guard !isStopped else { return }
      drop()
      keepOriginal()
      writing?.handedIn()
      keptDraft = nil
      step = .done(at)
      Live.end(live, done: true)
      live = nil
      UINotificationFeedbackGenerator().notificationOccurred(.success)
      await changed()
    } catch {
      guard !isStopped else { return }
      if error.code == "expired", again {
        renew()
        return await send(again: false)
      }
      Live.move(live, up: pages.count { $0.isUp }, waiting: ["network", "server"].contains(error.code))
      if !["network", "server"].contains(error.code) {
        Live.end(live, done: false)
        live = nil
      }
      await refused(error)
    }
  }

  private func handIn(again: Bool) async throws(Refusal) -> Date {
    let asked = Sending(
      way: way, piece: piece, request: request ?? "", pages: pages.map(\.size), note: note.isEmpty ? nil : note,
      draft: keptDraft, followed: way == .revision ? nil : followed)
    let started = try await server.start(asked, me)
    submission = started.submission_id
    if started.state == "sent" { return Day.moment(started.sent_at) ?? Date() }
    let links = Dictionary(started.files.map { ($0.file_id, $0) }) { a, _ in a }
    for at in pages.indices where pages[at].file == nil {
      pages[at].file = started.files.first { $0.page == at + 1 }?.file_id
    }
    guard pages.allSatisfy({ $0.file.flatMap { links[$0] } != nil }) else { throw Refusal() }
    (submission, finishBy) = (started.submission_id, Day.moment(started.finish_by))
    keep()
    try await putUp(links)
    do throws(Refusal) {
      let done = try await server.finish(way, started.submission_id, files: pages.compactMap(\.file), me)
      return Day.moment(done.sent_at) ?? Date()
    } catch {
      // Pages the server does not have after all go again, once.
      guard error.code == "missing_pages", let missing = error.missing, !missing.isEmpty else { throw error }
      for at in pages.indices where missing.contains(pages[at].file ?? "") { pages[at].isUp = false }
      guard again else { throw Refusal(code: "page", room: pages.firstIndex { !$0.isUp }) }
      return try await handIn(again: false)
    }
  }

  /// Three pages at a time, in order, each with its thumbnail. After one that will not go, no more are started.
  private func putUp(_ links: [String: UploadLink]) async throws(Refusal) {
    let server = server
    var waiting = pages.enumerated().compactMap { at, page in
      page.isUp ? nil : page.file.flatMap { links[$0] }.map { (at: at, page: page, link: $0) }
    }[...]
    var failed: (Int, Refusal)?
    await withTaskGroup(of: (Int, Refusal?).self) { group in
      for next in waiting.prefix(3) { group.addTask { (next.at, await Self.put(next.page, next.link, server)) } }
      waiting = waiting.dropFirst(3)
      for await (at, refusal) in group {
        if let refusal {
          if at < failed?.0 ?? .max { failed = (at, refusal) }
          continue
        }
        pages[at].isUp = true
        keep()
        Live.move(live, up: pages.count { $0.isUp })
        if failed == nil, !isStopped, let next = waiting.popFirst() {
          group.addTask { (next.at, await Self.put(next.page, next.link, server)) }
        }
      }
    }
    guard let (at, refusal) = failed else { return }
    // "page" is this app's own: the one in `room` would not go up, and the connection is not why.
    throw refusal.code == "refused" ? Refusal(code: "page", room: at) : refusal
  }

  nonisolated private static func put(_ page: WorkPage, _ link: UploadLink, _ server: any StudentServer) async
    -> Refusal?
  {
    guard let full = URL(string: link.upload_url), let small = URL(string: link.thumb_upload_url) else {
      return Refusal()
    }
    do throws(Refusal) {
      try await server.put(page.jpeg, at: full)
      try await server.put(page.thumb, at: small)
      return nil
    } catch { return error }
  }

  private func refused(_ refusal: Refusal) async {
    switch refusal.code {
    case "signed_out", "card_stopped", "card_expired", "closed": ended(refusal)
    case "network", "server": step = .waiting
    case "page": step = .pageFailed(refusal.room ?? 0)
    case "expired": expire()
    default:
      step = .check
      message = refusal.handInWords
      // What can be put right here keeps its pages and tries again as it is; anything else starts afresh.
      if refusal.code == "too_many_pages", let room = refusal.room, room > 0 { self.room = room }
      if !["too_many_pages", "too_many", "card_locked"].contains(refusal.code) { renew(for: nil) }
      if ["draft_changed", "no_writing"].contains(refusal.code) {
        keptDraft = nil
      } else {
        await changed()
      }
    }
  }

  /// The pages stay on the device, for the next press or the next time the app opens.
  private func expire() {
    renew()
    if alone == nil { keep() }
    step = .expired
    Live.end(live, done: false)
    live = nil
  }

  /// A new send, with two hours of its own. nil: none until the next press.
  private func renew(for next: String? = UUID().uuidString.lowercased()) {
    drop()
    (request, submission, finishBy) = (next, nil, nil)
    for at in pages.indices { (pages[at].file, pages[at].isUp) = (nil, false) }
  }

  private func keep() {
    guard let outbox, let request, !isStopped else { return }
    let kept = Outbox.Kept(
      request: request, enrollment: me.enrollment, piece: piece, title: title, way: way, note: note, draft: keptDraft,
      followed: followed, submission: submission, finishBy: finishBy,
      pages: pages.map {
        .init(id: $0.id, width: $0.width, height: $0.height, from: $0.from, file: $0.file, isUp: $0.isUp)
      })
    outbox.keep(kept, pages)
  }
  private func drop() { if let outbox, let request { outbox.drop(request) } }

  /// The student signed out: nothing more of theirs is sent or kept.
  func stop() {
    isStopped = true
    writing?.stop()
    Live.end(live, done: false)
  }
}

extension HandIn {
  /// Work the phone does not keep (`keep()`), or a send going now.
  var isOnlyHere: Bool {
    switch step {
    case .done: false
    case .sending: true
    case .check: alone != nil || !pages.isEmpty || !note.isEmpty || isReading || writing?.isUnsaved == true
    case .waiting, .pageFailed, .expired: alone != nil || outbox == nil
    }
  }
}

/// The half minute iOS gives to finish when the student leaves the app in the middle of a send.
@MainActor private final class HeldOpen {
  private var id = UIBackgroundTaskIdentifier.invalid

  init() { id = UIApplication.shared.beginBackgroundTask { [weak self] in self?.end() } }
  func end() {
    UIApplication.shared.endBackgroundTask(id)
    id = .invalid
  }
}

extension HandIn {
  /// A Word file the handed-in writing came from goes to the teacher afterwards, quietly: if it fails, the writing is
  /// still in (s/send-word-keep.ts, handedIn).
  fileprivate func keepOriginal() {
    guard let docx = writing?.original, keptDraft != nil, let submission else { return }
    let (server, me) = (server, me)
    Task { try? await server.keepOriginal(docx, with: submission, me) }
  }
}

/// A PowerPoint, Excel, Keynote or Numbers file, handed in on its own as it is (AloneFile.swift).
extension HandIn {
  /// A file handed in as it is: only on its own, never with pages or writing, and never as a revision.
  func choose(_ file: AloneFile, alongside more: Bool = false) {
    guard step == .check else { return }
    message = file.cant(way: way, with: more || !pages.isEmpty || writing?.hasWords == true)
    if message == nil { alone = file }
  }
  func dropAlone() { alone = nil }

  fileprivate func go(_ file: AloneFile) async {
    if request == nil { renew() }
    step = .sending
    let asked = AloneStart(
      way: way, piece: piece, kind: file.kind.ending, bytes: file.data.count, note: note.isEmpty ? nil : note,
      followed: followed, request: request ?? "")
    do throws(Refusal) {
      let at = try await file.handIn(asked, server: server, me: me)
      guard !isStopped else { return }
      (alone, request) = (nil, nil)
      step = .done(at)
      UINotificationFeedbackGenerator().notificationOccurred(.success)
      await changed()
    } catch {
      guard !isStopped else { return }
      await refused(error)
    }
  }
}
