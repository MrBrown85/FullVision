import Foundation
import Observation
import TeacherKit

/// One class's Observations as they are on screen. Every word is the page rules' (features/observations/model), read in
/// one answer. Another visit or another class has a model of its own: it starts at the newest, every private note covered.
@MainActor @Observable
final class ObservationsModel {
  /// What a read is asked for. A change in any of it reads again.
  struct Asked: Hashable {
    let version: Int
    let limit: Double?
    let uncovered: Set<String>
    let filters: Rules.NoteFilters
    let staying: Set<String>
  }

  /// The page as a visit starts, every private note covered, for the next one to show at once. Not once anything has
  /// changed: a note made private since would have its words on screen.
  private struct Kept {
    let version: Int
    let page: Rules.ObservationsPage
    let observed: [Door.StudentId: Rules.LastObserved]
  }

  private static let allNotes = Rules.NoteFilters(
    search: "", openConcerns: false, students: [], tags: [], types: [], contexts: [], date: nil, from: "", to: "")
  private static let asAVisitStarts = Asked(version: 0, limit: nil, uncovered: [], filters: allNotes, staying: [])

  let desk: Desk
  let classId: Door.ClassId
  private(set) var shown: Rules.ObservationsPage?
  /// How many show, once Show More has been pressed. Nil is as many as the page opens with.
  private(set) var limit: Double?
  private(set) var filters = allNotes
  /// The pointer or the keyboard rests on Open Concerns while it is off: the cards it would hide fade.
  var isPreviewing = false
  /// What is done to the notes: private ones shown, changing, deleting and follow-ups.
  let acts: NoteActs
  /// The box at the top of the page, always open.
  private(set) var note: Observing?
  /// The concerns resolved while Open Concerns is on, by card. They stay until the feed is next filtered.
  private(set) var staying: Set<String> = []
  /// How long since each student was last observed, beside their name in the student list.
  private(set) var observed: [Door.StudentId: Rules.LastObserved] = [:]
  /// Only those not observed for three weeks are in the student list.
  var isOverdueOnly = false
  /// The card a link led to, by its key.
  private(set) var revealed: String?
  @ObservationIgnored private var seeking: Door.ObservationId?
  /// Who was flagged from the box, while Undo is offered.
  private(set) var flagged: (students: [Door.Student], words: String)?
  /// What the page asks as it opens (model/feed.ts, openFeed).
  @ObservationIgnored private var opened: Rules.FeedAsked?
  /// How often a card has gone from under the button pressed on it: Filter then takes the keyboard.
  private(set) var cardsGone = 0
  /// The card pressed, and what was asked for then, until its own answer comes.
  @ObservationIgnored private var pressed: (card: String, asked: Asked)?
  @ObservationIgnored private var hasAskedForOlder = false
  @ObservationIgnored private var turn: Task<Void, Never>?

  init(_ desk: Desk, _ classId: Door.ClassId) {
    (self.desk, self.classId, acts) = (desk, classId, NoteActs(desk, classId))
    acts.heard = { [weak self] in self?.heard($0) }
    guard let last = desk.pages.last(Kept.self, in: classId), last.version == desk.version else { return }
    (shown, observed) = (last.page, last.observed)
  }

  var asked: Asked { asked(at: desk.version) }
  private func asked(at version: Int) -> Asked {
    Asked(version: version, limit: limit, uncovered: acts.uncovered, filters: filters, staying: staying)
  }
  var cards: [Rules.NoteCard] { shown?.feed.days.flatMap(\.cards) ?? [] }

  /// The feed follows an eighth of a second after typing stops: each key is asked for by itself, and the next one ends it.
  func readSoon() async throws {
    if shown != nil, filters.search != searched, !filters.search.isEmpty {
      try await Task.sleep(for: .milliseconds(125))
    }
    searched = filters.search
    try await read()
  }
  @ObservationIgnored private var searched = ""

  /// Throws when it can't be read, which the page says (Parts/PageReads.swift). What was on screen stays under that.
  func read() async throws {
    let rules = desk.door.rules
    try await askForOlder()
    await acts.followNames()
    if !staying.isEmpty, let names = try? await rules.keysNow(Array(staying)) { staying = Set(names) }
    let (choice, version) = (asked(at: 0), desk.version)
    let now = try await rules.readObservations(classId, asked: try await toAsk(rules))
    guard !Task.isCancelled else { return }
    if shown != now { shown = now }
    let days = try await rules.readLastObserved(classId)
    guard !Task.isCancelled else { return }
    observed = Dictionary(days.map { ($0.studentId, $0) }) { first, _ in first }
    if choice == Self.asAVisitStarts, version == desk.version {
      desk.pages.keep(Kept(version: version, page: now, observed: observed), in: classId)
    }
    if overdue == 0 { isOverdueOnly = false }
    if let pressed, pressed.asked != choice {
      self.pressed = nil
      if !cards.contains(where: { $0.key == pressed.card }) { cardsGone += 1 }
    }
    seek()
  }

  /// Asks for the older notes this Mac may lack, once each visit, when the class is here (web/useFeed.ts, useOlder).
  private func askForOlder() async throws {
    guard !hasAskedForOlder, try await desk.door.readClassState(classId) == .here, !Task.isCancelled else { return }
    hasAskedForOlder = true
    do { try await desk.door.askForOlder(classId) } catch {
      hasAskedForOlder = false
      throw error
    }
  }

  private func toAsk(_ rules: Rules) async throws -> Rules.FeedAsked {
    let first = if let opened { opened } else { try await rules.openFeed() }
    opened = first
    return Rules.FeedAsked(
      limit: limit ?? first.limit, uncovered: Array(acts.uncovered), filters: filters, staying: Array(staying))
  }

  /// A button on a card, whose change may take the card away.
  func press(_ card: Rules.NoteCard, _ change: () -> Void) {
    pressed = (card.key, asked(at: 0))
    change()
  }

  func showMore() {
    inTurn { [self] in
      let rules = desk.door.rules
      guard let now = try? await toAsk(rules), let more = try? await rules.showMore(now) else { return }
      // A search typed meanwhile starts at its own newest.
      if filters == now.filters { limit = more.limit }
    }
  }

  private func heard(_ news: NoteActs.Heard) {
    switch news {
    case .followedUp(let key, let isResolved): if isResolved, filters.openConcerns { staying.insert(key) }
    case .deleted: cardsGone += 1
    // Hidden again, words that a search found are no longer looked in, and the card may go.
    case .toggling(let card): press(card) {}
    }
  }

  // MARK: What it was opened for

  /// Takes what a link here asks for.
  func answer() {
    guard let asked = desk.noteAsked else { return }
    desk.noteAsked = nil
    if let id = asked.studentId { pick([id], isAdding: false) }
    if let id = asked.noteId {
      seeking = id
      seek()
    }
  }

  /// Opens the card asked for to its follow-ups. More are shown until it is there; a class without it changes nothing.
  private func seek() {
    guard let seeking, let feed = shown?.feed else { return }
    if let card = cards.first(where: { $0.id == seeking }) {
      acts.openList(card.key)
      (self.seeking, revealed) = (nil, card.key)
    } else if !feed.more.isEmpty {
      showMore()
    } else if !cards.isEmpty {
      self.seeking = nil
    }
  }

  /// Asks again for a class, or its older notes, that didn't load: the door's own Try Again asks for both.
  func tryAgain() async { try? await desk.door.trySavingAgain() }

  // MARK: Filters

  /// Why nothing shows, once a search or a filter has emptied the list: VoiceOver says it when it changes. A page that
  /// didn't load says so itself.
  var noMatch: String? {
    guard filters != opened?.filters, let empty = shown?.feed.empty, !empty.canTryAgain else { return nil }
    return [empty.title, empty.hint].filter { !$0.isEmpty }.joined(separator: ". ")
  }

  /// What is typed. A new search starts again at the newest, as a new filter does.
  var search: String {
    get { filters.search }
    set {
      guard newValue != filters.search else { return }
      (filters.search, limit, staying) = (newValue, nil, [])
      // The keyboard is in the search box now, whatever becomes of the card.
      pressed = nil
    }
  }

  /// Changes the filters as the page rules say (model/filters.ts), one change at a time so that none is lost. What is
  /// typed meanwhile stays.
  func filter(_ change: @escaping @MainActor (Rules, Rules.NoteFilters) async throws -> Rules.NoteFilters) {
    inTurn { [self] in
      guard var next = try? await change(desk.door.rules, filters) else { return pressed = nil }
      next.search = filters.search
      if next != filters { (filters, limit, staying) = (next, nil, []) }
    }
  }

  private func inTurn(_ work: @escaping @MainActor () async -> Void) {
    let last = turn
    turn = Task {
      await last?.value
      await work()
    }
  }

  // MARK: The student list

  var overdue: Int { observed.values.count(where: \.isOverdue) }

  /// Those picked stay in the list, so writing to one doesn't take their row away.
  func isListed(_ id: Door.StudentId) -> Bool {
    !isOverdueOnly || filters.students.contains(id) || observed[id]?.isOverdue == true
  }

  /// Only these students' notes, and the box takes them: the ones just pressed in the student list. `isAdding`: with ⌘ or
  /// ⇧, so those added in the box stay.
  func pick(_ students: Set<Door.StudentId>, isAdding: Bool) {
    let was = filters.students
    guard students != Set(was) else { return }
    let now = was.filter(students.contains) + students.filter { !was.contains($0) }
    (filters.students, limit, staying) = (now, nil, [])
    if let note { note.press(now, was: was, isAdding: isAdding) } else { unheard = now }
  }
  /// Pressed before the box was here.
  @ObservationIgnored private var unheard: [Door.StudentId] = []

  func filter(type: Rules.ObservationType) { filter { try await $0.typeTicked($1, type: type) } }
  func filter(tag: Door.TagId) { filter { try await $0.tagTicked($1, id: tag) } }

  func showAll() { showConcerns { _ in false } }
  /// Only the open concerns or, pressed again, everything.
  func flipConcerns() { showConcerns { !$0 } }

  private func showConcerns(_ change: @escaping @MainActor (Bool) -> Bool) {
    isPreviewing = false
    filter { _, now in
      var next = now
      next.openConcerns = change(now.openConcerns)
      return next
    }
  }

  // MARK: The box

  func openNote() async {
    guard note == nil else { return }
    let about = Rules.Subject(classId: classId, studentIds: [], workId: nil, canChange: true)
    note = await Observing.open(about, desk, staysOpen: true)
    if !unheard.isEmpty { note?.press(unheard, was: [], isAdding: false) }
    unheard = []
  }

  /// Says who has been flagged from the box, with Undo.
  func tellFlagged() async {
    guard let students = note?.flagged, !students.isEmpty,
      let words = try? await desk.door.rules.flaggedWords(students)
    else { return }
    flagged = (students, words)
  }

  /// Who to take the flag off is known at the press: the message can go before anything else runs.
  func unflag() {
    guard let students = flagged?.students else { return }
    forgetFlagged()
    Task { for student in students { try? await desk.door.setFlagged(classId, studentId: student.id, flagged: false) } }
  }

  func forgetFlagged() {
    flagged = nil
    note?.forgetFlagged()
  }
}
