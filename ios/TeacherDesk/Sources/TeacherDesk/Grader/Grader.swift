import AppKit
import Observation
import TeacherKit

/// The Grader while it is open: whose grade it shows, and the box being typed in. Every word, order, grade and rule is
/// the page rules' (features/grader/model). One thing is done at a time, in the order asked, so a box is saved before
/// what the teacher did next.
@MainActor @Observable
final class Grader: Identifiable {
  /// Where the keyboard can be.
  enum Focus: Hashable {
    /// Nowhere on the page in particular.
    case page
    case card(Door.RowId)
    case check(Door.CheckId)
    case box(Box)
  }

  enum Box: Hashable {
    case score, comment
    case number(Door.WindowKey, Door.ReadingField)
  }

  /// A box with words in it that may not be saved yet, and the page they were typed on.
  struct Typed: Equatable {
    let box: Box
    let place: Rules.GraderPlace
    var text: String
    /// What is saved, or on its way. Only other words are saved, or they would write over another device's newer ones.
    var was: String
  }

  private(set) var place: Rules.GraderPlace
  private(set) var shown: Rules.GraderShown
  private(set) var typed: Typed?
  /// Said over the foot for a while, whoever is on the page by then.
  var told: Rules.GraderTold?
  /// Steps asked for and not finished: a key pressed meanwhile is for the student who is coming.
  var stepping = 0
  /// There is a change made here to take back. ⌘Z stops there: one from before is not on this page.
  private(set) var hasUndo = false
  /// Changes asked for here, and not on the page yet. ⌘Z pressed meanwhile is for the last of them.
  var changing = 0
  var isDone = false
  /// Nil until the Grader is on screen: SwiftUI gives the keyboard to nothing before.
  var focus: Focus? {
    didSet { if let card = cardIn(focus) { lastCard = card } }
  }
  /// The card the keyboard was last on.
  @ObservationIgnored private var lastCard: Door.RowId?
  /// The criteria whose checklists are not as the teacher has them by default.
  private var flipped: Set<Door.RowId> = []
  /// Keys pressed before it was on screen.
  @ObservationIgnored var early: [GridKey] = []
  /// What takes its keys, in the order pressed.
  @ObservationIgnored weak var keys: GraderKeys.KeyTaker?
  /// The window it is in. Another can have a box of its own, as Settings does.
  private var window: NSWindow? { keys?.window }
  /// The box being typed in, as AppKit has it.
  var editor: NSTextView? { window?.firstResponder as? NSTextView }

  let desk: Desk
  /// Undo and Redo go back no further than this: the change before it would go unseen.
  let since: Double
  @ObservationIgnored private var turn: Task<Void, Never>?
  @ObservationIgnored private var resting: Task<Void, Never>?
  @ObservationIgnored var forgetting: Task<Void, Never>?

  var rules: Rules { desk.door.rules }

  static func open(_ place: Rules.GraderPlace, _ desk: Desk) async -> Grader? {
    let rules = desk.door.rules
    guard let place = try? await rules.openOn(place, studentId: place.studentId),
      let shown = try? await rules.readGraderOnMac(place), let since = try? await desk.door.beginUndo()
    else { return nil }
    Task { try? await desk.door.lookForQuizzes(place.classId) }
    return Grader(place, shown, since: since, desk)
  }

  private init(_ place: Rules.GraderPlace, _ shown: Rules.GraderShown, since: Double, _ desk: Desk) {
    (self.place, self.shown, self.since, self.desk) = (place, shown, since, desk)
  }

  // MARK: Reading

  /// Something changed, here or on another device. It waits while a box is typed in.
  func read() async {
    inTurn { [self] in if typed == nil { await load(place) } }
    await turnsTaken()
  }

  /// The page for a student: their pair's or group's while they are in it, and that one's from then on, whoever leaves it.
  func open(on student: Door.StudentId) async {
    if let next = try? await rules.openOn(place, studentId: student) { await load(next) }
  }

  func load(_ next: Rules.GraderPlace) async {
    do {
      guard let page = try await rules.readGraderOnMac(next) else { return isDone = true }
      (place, shown) = (next, page)
      hasUndo = try await desk.door.canUndoSince(next.classId, since: since)
    } catch {}  // The engine has stopped: the page is going.
  }

  func inTurn(_ work: @escaping @MainActor () async -> Void) {
    let last = turn
    turn = Task {
      await last?.value
      await work()
    }
  }

  private func turnsTaken() async {
    var last: Task<Void, Never>?
    repeat {
      last = turn
      await last?.value
    } while last != turn
  }

  // MARK: Typing

  /// What a box holds: the words being typed for this student, or those saved.
  func text(in box: Box) -> String {
    if let typed, typed.box == box, typed.place == place { return typed.text }
    return saved(in: box)
  }

  func saved(in box: Box) -> String {
    switch box {
    case .score: shown.score?.text ?? ""
    case .comment: shown.comment?.text ?? ""
    case .number(_, let field):
      shown.benchmark?.measures.flatMap(\.boxes).first { $0.field == field }?.text ?? ""
    }
  }

  /// The box no longer holds what is saved.
  var isTyped: Bool { typed.map { $0.text != saved(in: $0.box) } ?? false }

  /// What a box now holds. `was` is what it held when it was drawn, on the page it was drawn for.
  func type(_ text: String, was: String, in box: Box, on drawn: Rules.GraderPlace) {
    guard text != (drawn == place ? self.text(in: box) : was) else { return }
    if let typed, typed.box != box || typed.place != drawn {
      leave()
      self.typed = nil
    }
    typed = Typed(box: box, place: drawn, text: text, was: typed?.was ?? was)
    resting?.cancel()
    // The page has gone on to the next student since: nothing will leave this box again.
    if drawn != place { return leave() }
    guard box == .comment, let rest = shown.comment?.savesAfter else { return }
    resting = Task { [weak self] in
      try? await Task.sleep(for: .milliseconds(rest))
      if !Task.isCancelled { self?.save() }
    }
  }

  /// Saves the box being typed in, for the student it was typed for.
  func leave() {
    resting?.cancel()
    guard typed != nil else { return }
    save()
    inTurn { [self] in
      // Read before the box lets go of its words, so it never shows the old ones between.
      await load(place)
      if typed?.text == typed?.was { typed = nil }
    }
  }

  private func save() {
    guard let typed, typed.text != typed.was else { return }
    self.typed?.was = typed.text
    inTurn { [self] in await save(typed.text, in: typed.box, on: typed.place) }
  }

  /// To the grade that page is on by now: a group's goes to those still in it, and one that is gone takes nothing.
  private func save(_ text: String, in box: Box, on place: Rules.GraderPlace) async {
    guard let cell = try? await rules.cellNow(place) else { return tell(try? await rules.notSaved()) }
    switch box {
    case .score: tell(try? await rules.scoreLeft(cell, text: text))
    case .comment: tell(try? await rules.commentLeft(cell, text: text))
    case .number(let window, let field):
      tell(try? await rules.numberLeft(cell, window: window, field: field, text: text))
    }
  }

  /// The words saved go back in the box, which is left.
  func putBack() {
    typed = nil
    goBack()
  }

  /// Out of a box to the card the keyboard was on before it, so 1 to 4 grade it at once.
  func goBack() {
    let row = shown.cards.map(\.rowId).first { $0 == lastCard } ?? shown.cards.first?.rowId
    went(to: row.map(Focus.card) ?? .page)
  }

  private func cardIn(_ focus: Focus?) -> Door.RowId? {
    switch focus {
    case .card(let row): row
    case .check(let check): shown.cards.first { $0.levels.contains { $0.checks.contains { $0.id == check } } }?.rowId
    default: nil
    }
  }

  /// The keyboard has gone somewhere: the box it was in is left.
  func went(to now: Focus?) {
    focus = now
    if let typed, now != .box(typed.box) { leave() }
  }

  /// Saves the box still being typed in, and waits for all that was asked: the app is quitting, or the teacher is
  /// signing out.
  func finish() async {
    leave()
    await turnsTaken()
  }

  // MARK: Checklists

  func isOpen(_ card: Rules.GraderCard) -> Bool { shown.checklistsOpen != flipped.contains(card.rowId) }
  func fold(_ card: Rules.GraderCard) { flipped.formSymmetricDifference([card.rowId]) }
}
