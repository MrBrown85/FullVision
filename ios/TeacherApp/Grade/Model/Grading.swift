import Foundation
import Observation

/// The open grader (teacher-mobile/tab-grade.ts, Speed): its cards and the one on screen, what is typed and not saved
/// yet, and a return held for Undo. The levels, the words and every save are the web page's (Pack/).
@MainActor @Observable
final class Grading {
  /// A line over the bar, with Undo while there is something to undo.
  struct Said: Equatable {
    let id = UUID()
    let text: String
    var undo: (@MainActor () async -> Void)?
    static func == (one: Said, two: Said) -> Bool { one.id == two.id }
  }

  struct Question {
    let asks: Asks
    let button: String
    var cancel = "Cancel"
    var deletes = false
    let yes: @MainActor () async -> Void
  }

  struct CaughtUp: Decodable, Equatable, Sendable {
    struct Next: Decodable, Equatable, Sendable { let id: String, title: String }
    let line: String
    let next: Next?
  }

  /// A return or a Take Back waiting on its Undo: nothing is sent until it is let go.
  struct Held: Equatable {
    enum Kind { case returning, takingBack }
    let kind: Kind
    let page: GradePage.ID
    let aid: String
    let ids: [String]
  }
  private struct Returning: Decodable, Sendable { let ids: [String], name: String }

  let teacher: Teacher
  private(set) var pages: [GradePage] = []
  var at: GradePage.ID?
  private(set) var cards: [GradePage.ID: GradeCard] = [:]
  /// The pieces graded by competency, not by the rubric.
  private(set) var byTag: Set<String> = []
  private(set) var held: Held?
  private(set) var said: Said?
  var question: Question?
  var caughtUp: CaughtUp?
  /// Points: the next card's field takes the cursor.
  var typesNext = false
  /// Not-in cards whose rows were opened, and rows whose checklist or comment is open.
  var opened: Set<String> = []
  private var how: [String: Any] = [:]
  /// Words typed and not saved yet, by page and row; each stays until its save works.
  private struct Typed { let id = UUID(), text: String, save: () async -> Bool }
  private var typed: [String: Typed] = [:]
  /// False until the grader's first read worked: until then it shows nothing.
  private(set) var loaded = false
  private var opening: (aid: String, sid: String?)?
  private var typing: Task<Void, Never>?
  private var holding: Task<Void, Never>?

  init(teacher: Teacher) { self.teacher = teacher }

  var index: Int? { pages.firstIndex { $0.id == at } }
  var page: GradePage? { index.map { pages[$0] } }
  var card: GradeCard? { at.flatMap { cards[$0] } }
  var isLast: Bool { index == pages.count - 1 }

  // MARK: The cards

  /// `waiting`: only the work waiting, as it is now. `order`: these students, in this order. `pieces`: one student's
  /// work. Whoever is in the grader when it opens stays in it.
  func open(_ aid: String, at sid: String?, waiting: Bool = false, order: [String]? = nil, pieces: Bool = false) async {
    how = pieces ? ["pieces": sid ?? ""] : order.map { ["ids": $0] } ?? (waiting ? ["only": true] : [:])
    cards = [:]
    caughtUp = nil
    opening = (aid, sid)
    await tryOpening()
  }

  /// The first read: on a failure nothing shows, and the next change in the data layer tries again.
  private func tryOpening() async {
    guard let (aid, sid) = opening else { return }
    do {
      let now: [GradePage] = try await teacher.read("pages", aid, how) ?? []
      let card: GradeCard? = if let sid { try await teacher.read("card", aid, sid, false) } else { nil }
      pages = now
      if how["only"] != nil { how = ["ids": pages.map(\.sid)] }
      at = pages.first { $0.aid == aid && $0.sid == (card?.sid ?? sid) }?.id ?? pages.first?.id
      (loaded, opening) = (true, nil)
    } catch {
      return
    }
  }

  /// After a change: who is graded, and the cards when a member of a group came or went.
  func readPages() async {
    guard loaded else { return await tryOpening() }
    guard let page else { return }
    let was = index ?? 0
    guard let now: [GradePage] = try? await teacher.read("pages", page.aid, how) else { return }
    if how["pieces"] != nil {
      pages = pages.map { old in now.first { $0.id == old.id } ?? old }
    } else if now != pages {
      pages = now
      if self.page == nil { at = pages.isEmpty ? nil : pages[min(was, pages.count - 1)].id }
    }
    if caughtUp != nil { caughtUp = await done(page.aid) }
  }

  func read(_ page: GradePage) async {
    let card: GradeCard? = await teacher.grade("card", page.aid, page.sid, byTag.contains(page.aid))
    if let card, cards[page.id] != card { cards[page.id] = card }
  }

  func switchView(_ aid: String) {
    if byTag.remove(aid) == nil { byTag.insert(aid) }
  }

  // MARK: What is typed

  /// Words typed are saved a moment after the last key, and before anything leaves the card. `key` is the page and
  /// the row, so two rows named alike never share one.
  func type(_ key: String, _ text: String, save: @escaping () async -> Bool) {
    typed[key] = Typed(text: text, save: save)
    typing?.cancel()
    typing = Task {
      try? await Task.sleep(for: .milliseconds(800))
      if !Task.isCancelled { await saveTyped() }
    }
  }

  /// What was typed in this box and not saved yet, so the box shows it again after a swipe away and back.
  func unsaved(_ key: String) -> String? { typed[key]?.text }

  func saveTyped() async {
    for (key, entry) in typed {
      if await entry.save(), typed[key]?.id == entry.id { typed[key] = nil }
    }
  }

  // MARK: Returning

  func returnAndNext() async {
    guard let page else { return }
    await saveTyped()
    let going: Returning? = await teacher.grade("returning", page.aid, page.sid)
    guard let going, self.page == page else { return }
    await hold(
      .init(kind: .returning, page: page.id, aid: page.aid, ids: going.ids), says: "Returned to \(going.name)", 7)
    await moveOn(from: page)
  }

  func next() async {
    guard let page else { return }
    await saveTyped()
    await moveOn(from: page)
  }

  private func moveOn(from page: GradePage) async {
    guard let index, self.page == page else { return }
    if index < pages.count - 1 { at = pages[index + 1].id } else { caughtUp = await done(page.aid) }
  }

  private func done(_ aid: String) async -> CaughtUp? {
    await teacher.grade("caughtUp", aid, held.map { $0.aid == aid && $0.kind == .returning ? $0.ids : [] } ?? [])
  }

  func takeBack() async {
    guard let page, let card else { return }
    let held = Held(kind: .takingBack, page: page.id, aid: page.aid, ids: [page.sid])
    let name: String = await teacher.grade("firstName", card.sid) ?? card.name
    await hold(held, says: "Taking back from \(name)", 6)
  }

  private func hold(_ new: Held, says text: String, _ seconds: Int) async {
    await flush()
    held = new
    say(text, for: seconds) { [weak self] in
      guard let self, self.held == new else { return }
      self.holding?.cancel()
      self.held = nil
      self.caughtUp = nil
      self.at = new.page
    }
    holding = Task {
      try? await Task.sleep(for: .seconds(seconds))
      if !Task.isCancelled { await flush() }
    }
  }

  /// What is held is sent now: the next return, leaving the grader, and leaving the app each do this.
  func flush() async {
    guard let held else { return }
    self.held = nil
    said = nil
    if held.kind == .returning {
      await teacher.mark("returnCard", held.aid, held.ids)
    } else {
      await teacher.mark("takeBack", held.aid, held.ids[0])
    }
  }

  /// Everything typed or held, saved: the grader or the app is being left.
  func leave() async {
    await saveTyped()
    await flush()
  }

  // MARK: What is said

  func say(_ text: String, for seconds: Int = 6, undo: (@MainActor () async -> Void)? = nil) {
    guard !text.isEmpty else { return }
    let new = Said(text: text, undo: undo)
    said = new
    Task {
      try? await Task.sleep(for: .seconds(seconds))
      if said == new { said = nil }
    }
  }

  func undo() async {
    let undo = said?.undo
    said = nil
    await undo?()
    teacher.changed()
  }
}
