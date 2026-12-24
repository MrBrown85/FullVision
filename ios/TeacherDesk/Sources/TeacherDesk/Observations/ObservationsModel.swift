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
  }

  let desk: Desk
  let classId: Door.ClassId
  private(set) var shown: Rules.ObservationsPage?
  /// How many show, once Show More has been pressed. Nil is as many as the page opens with.
  private(set) var limit: Double?
  private(set) var filters = Rules.NoteFilters(
    search: "", openConcerns: false, students: [], tags: [], types: [], contexts: [], date: nil, from: "", to: "")
  /// The pointer or the keyboard rests on Open Concerns while it is off: the cards it would hide fade.
  var isPreviewing = false
  /// The private notes the teacher is showing, by card.
  private(set) var uncovered: Set<String> = []
  /// Add Observation, while it is open.
  var observing: Observing?
  /// Who was flagged from it, said once it has closed.
  private(set) var flagged: (students: [Door.Student], words: String)?
  /// What the page asks as it opens (model/feed.ts, openFeed).
  @ObservationIgnored private var opened: Rules.FeedAsked?
  /// How often a card has gone from under the button pressed on it: Filter then takes the keyboard.
  private(set) var cardsGone = 0
  /// The card pressed, and what was asked for then, until its own answer comes.
  @ObservationIgnored private var pressed: (card: String, asked: Asked)?
  @ObservationIgnored private var isOpening = false
  @ObservationIgnored private var hasAskedForOlder = false
  @ObservationIgnored private var turn: Task<Void, Never>?

  init(_ desk: Desk, _ classId: Door.ClassId) { (self.desk, self.classId) = (desk, classId) }

  var asked: Asked { asked(at: desk.version) }
  private func asked(at version: Int) -> Asked {
    Asked(version: version, limit: limit, uncovered: uncovered, filters: filters)
  }
  /// This page in today's FullVision.
  var today: URL { Today.at("/observations", [URLQueryItem(name: "course", value: classId.rawValue)]) }
  var cards: [Rules.NoteCard] { shown?.feed.days.flatMap(\.cards) ?? [] }

  /// Throws when it can't be read, which the page says (Parts/PageReads.swift). What was on screen stays under that.
  func read() async throws {
    let rules = desk.door.rules
    try await askForOlder()
    let choice = asked(at: 0)
    let now = try await rules.readObservations(classId, asked: try await toAsk(rules))
    guard !Task.isCancelled else { return }
    if shown != now { shown = now }
    if let pressed, pressed.asked != choice {
      self.pressed = nil
      if !cards.contains(where: { $0.key == pressed.card }) { cardsGone += 1 }
    }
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
    return Rules.FeedAsked(limit: limit ?? first.limit, uncovered: Array(uncovered), filters: filters, staying: [])
  }

  /// Covered until the teacher asks, and from the moment they press Hide, whatever the last answer held.
  func isCovered(_ card: Rules.NoteCard) -> Bool {
    card.isCovered || !card.privacy.isEmpty && !uncovered.contains(card.key)
  }

  func toggle(_ card: Rules.NoteCard) { press(card) { uncovered.formSymmetricDifference([card.key]) } }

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
      (filters.search, limit) = (newValue, nil)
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
      if next != filters { (filters, limit) = (next, nil) }
    }
  }

  private func inTurn(_ work: @escaping @MainActor () async -> Void) {
    let last = turn
    turn = Task {
      await last?.value
      await work()
    }
  }

  /// Only these students' notes: the ones picked in the student list.
  func pick(_ students: Set<Door.StudentId>) {
    guard students != Set(filters.students) else { return }
    (filters.students, limit) = (Array(students), nil)
  }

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

  // MARK: Add Observation

  private var about: Rules.Subject { Rules.Subject(classId: classId, studentIds: [], workId: nil, canChange: true) }

  /// The second click of a double can come before the box is up.
  func add() async {
    guard !isOpening, observing == nil else { return }
    isOpening = true
    defer { isOpening = false }
    flagged = nil
    observing = await Observing.open(about, desk)
  }

  func added(_ note: Observing) async {
    guard !note.flagged.isEmpty, let words = try? await desk.door.rules.flaggedWords(note.flagged) else { return }
    flagged = (note.flagged, words)
  }

  /// Who to take the flag off is known at the press: the message can go before anything else runs.
  func unflag() {
    guard let students = flagged?.students else { return }
    flagged = nil
    Task { for student in students { try? await desk.door.setFlagged(classId, studentId: student.id, flagged: false) } }
  }

  func forgetFlagged() { flagged = nil }
}
