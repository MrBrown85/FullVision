import Foundation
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

  /// A box with words in it that may not be saved yet, and whose they are.
  struct Typed: Equatable {
    let box: Box
    let cell: Door.Cell
    var text: String
  }

  private(set) var place: Rules.GraderPlace
  private(set) var shown: Rules.GraderShown
  private(set) var typed: Typed?
  /// Said over the foot for a while, whoever is on the page by then.
  private(set) var told: Rules.GraderTold?
  /// Steps asked for and not finished: a key pressed meanwhile is for the student who is coming.
  private(set) var stepping = 0
  /// There is a change made here to take back. ⌘Z stops there: one from before is not on this page.
  private(set) var hasUndo = false
  private(set) var isDone = false
  var focus: Focus?

  let desk: Desk
  @ObservationIgnored private let changeBefore: Door.ChangeId?
  @ObservationIgnored private var turn: Task<Void, Never>?
  @ObservationIgnored private var resting: Task<Void, Never>?
  @ObservationIgnored private var forgetting: Task<Void, Never>?

  private var rules: Rules { desk.door.rules }

  static func open(_ place: Rules.GraderPlace, _ desk: Desk) async -> Grader? {
    guard let shown = try? await desk.door.rules.readGrader(place) else { return nil }
    let before = try? await desk.door.lastChange(place.classId)
    Task { try? await desk.door.lookForQuizzes(place.classId) }
    return Grader(place, shown, changeBefore: before ?? nil, desk)
  }

  private init(
    _ place: Rules.GraderPlace, _ shown: Rules.GraderShown, changeBefore: Door.ChangeId?, _ desk: Desk
  ) {
    (self.place, self.shown, self.changeBefore, self.desk) = (place, shown, changeBefore, desk)
    focus = shown.startsOnScore ? .box(.score) : shown.cards.first.map { .card($0.rowId) } ?? .page
  }

  // MARK: Reading

  /// Something changed, here or on another device. It waits while a box is typed in.
  func read() async {
    inTurn { [self] in if typed == nil { await load(place) } }
    await turnsTaken()
  }

  private func load(_ next: Rules.GraderPlace) async {
    do {
      guard let page = try await rules.readGrader(next) else { return isDone = true }
      (place, shown) = (next, page)
      hasUndo = try await desk.door.lastChange(next.classId) != changeBefore
    } catch {}  // The engine has stopped: the page is going.
  }

  private func inTurn(_ work: @escaping @MainActor () async -> Void) {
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
    if let typed, typed.box == box, typed.cell == shown.cell { return typed.text }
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

  func type(_ text: String, in box: Box) {
    guard text != self.text(in: box) else { return }
    if let typed, typed.box != box || typed.cell != shown.cell { leave() }
    typed = Typed(box: box, cell: shown.cell, text: text)
    resting?.cancel()
    guard box == .comment, let rest = shown.comment?.savesAfter else { return }
    resting = Task { [weak self] in
      try? await Task.sleep(for: .milliseconds(rest))
      if !Task.isCancelled, let self, let typed { inTurn { await self.save(typed) } }
    }
  }

  /// Saves the box being typed in, for the student it was typed for.
  func leave() {
    resting?.cancel()
    guard let typed else { return }
    inTurn { [self] in await finish(typed) }
  }

  private func finish(_ left: Typed) async {
    await save(left)
    // Read before the box lets go of its words, so it never shows the old ones between.
    await load(place)
    if typed == left { typed = nil }
  }

  private func save(_ typed: Typed) async {
    let (cell, text) = (typed.cell, typed.text)
    switch typed.box {
    case .score: tell(try? await rules.scoreLeft(cell, text: text))
    case .comment: tell(try? await rules.commentLeft(cell, text: text))
    case .number(let window, let field):
      tell(try? await rules.numberLeft(cell, window: window, field: field, text: text))
    }
  }

  /// The words saved go back in the box, which is left.
  func putBack() {
    typed = nil
    focus = .page
  }

  /// The keyboard has gone somewhere: the box it was in is left.
  func went(to now: Focus?) {
    focus = now
    if let typed, now != .box(typed.box) { leave() }
  }

  // MARK: Pressing

  /// Does what a press asks, for the student it was pressed on. The box being typed in is saved first: Missing would
  /// lock it.
  func act(_ rule: @escaping (Rules, Door.Cell) async throws -> Rules.GraderTold?) {
    let cell = shown.cell
    leave()
    inTurn { [self] in
      tell(try? await rule(rules, cell))
      await load(place)
    }
  }

  func pick(_ level: Rules.CardLevel, on card: Rules.GraderCard) {
    focus = .card(card.rowId)
    act { try await $0.levelPicked($1, rowId: card.rowId, key: level.key) }
  }

  func pick(sign: Int, on card: Rules.GraderCard) {
    focus = .card(card.rowId)
    act { try await $0.plusMinusPicked($1, rowId: card.rowId, sign: sign) }
  }

  /// Goes to the student before or after, once the box is saved.
  func step(_ way: KeyPath<Rules.GraderBar, Rules.GraderStep>) {
    leave()
    stepping += 1
    inTurn { [self] in
      defer { stepping -= 1 }
      guard let student = shown.bar[keyPath: way].studentId else { return }
      var next = place
      next.studentId = student
      await load(next)
      if shown.startsOnScore { focus = .box(.score) }
    }
  }

  func close() {
    leave()
    inTurn { [self] in isDone = true }
  }

  /// Saves the box still being typed in, and waits for all that was asked: the app is quitting, or the teacher is
  /// signing out.
  func finish() async {
    leave()
    await turnsTaken()
  }

  // MARK: Telling and undo

  /// Takes back the last change made here, and shows whose it was. A box being typed in has its own Undo.
  func undo() {
    guard hasUndo else { return }
    inTurn { [self] in await show(try? await desk.door.undoLast(place.classId)) }
  }

  /// Does again what the last Undo took back.
  func redo() {
    inTurn { [self] in await show(try? await desk.door.redoLast(place.classId)) }
  }

  /// Undo on what is said.
  func takeBack(_ change: Door.ChangeId) {
    told = nil
    inTurn { [self] in await show(try? await desk.door.undoChange(change)) }
  }

  private func show(_ undone: Door.Undone??) async {
    var next = place
    if let cell = undone??.cell, cell.assessmentId == place.assessmentId, cell.studentId != shown.cell.studentId {
      next.studentId = cell.studentId
    }
    await load(next)
  }

  private func tell(_ said: Rules.GraderTold?) {
    guard let said else { return }
    told = said
    forgetting?.cancel()
    forgetting = Task { [weak self] in
      try? await Task.sleep(for: .milliseconds(said.lasts))
      if !Task.isCancelled { self?.told = nil }
    }
  }
}
