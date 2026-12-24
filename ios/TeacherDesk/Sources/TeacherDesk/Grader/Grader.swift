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
    /// A comment on one criterion or competency.
    case row(Door.RowId, Door.RowComment)
    case number(Door.WindowKey, Door.ReadingField)

    var isComment: Bool {
      switch self {
      case .comment, .row: true
      case .score, .number: false
      }
    }
  }

  /// A box with words in it that may not be saved yet, and the page they were typed on.
  struct Typed: Equatable {
    let box: Box
    let place: Rules.GraderPlace
    var text: String
    /// What is saved, or on its way. Only other words are saved, or they would write over another device's newer ones.
    var was: String
  }

  struct Pressed: Equatable {
    let row: Door.RowId
    let cell: Door.Cell
    let times: Int
  }

  private(set) var place: Rules.GraderPlace
  private(set) var shown: Rules.GraderShown
  private(set) var typed: Typed?
  /// The levels last pressed.
  var pressed: Pressed?
  /// Said over the page for a while, whoever is on the page by then.
  var told: Rules.GraderTold?
  /// What a Return or a Take Back asks before it goes on.
  var asked: MenuQuestion?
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
  /// Whose comment is open under each criterion. The next student's is shut.
  private var commenting: [Door.RowId: Door.StudentId] = [:]
  /// The one just opened, until its box is on screen.
  @ObservationIgnored private var opening: Box?
  /// The comment offered that shows whole in grey in the empty box, and all the box offers.
  var grey = ""
  @ObservationIgnored var offered: [String] = []
  /// Keys pressed before it was on screen.
  @ObservationIgnored var early: [GridKey] = []
  /// What takes its keys, in the order pressed.
  @ObservationIgnored weak var keys: GraderKeys.KeyTaker?
  /// The window it is in. Another can have a box of its own, as Settings does.
  private var window: NSWindow? { keys?.window }
  /// The last mouse press was one whose second, in a double click, counts too: on ‹ or ›, or in a box.
  @ObservationIgnored var countsTwice = false
  /// The box being typed in, as AppKit has it.
  var editor: NSTextView? { window?.firstResponder as? NSTextView }

  let desk: Desk
  /// What the student handed in, beside the grading.
  let work: StudentWork
  /// Undo and Redo go back no further than this: the change before it would go unseen.
  let since: Double
  @ObservationIgnored private var turn: Task<Void, Never>?
  @ObservationIgnored private var resting: Task<Void, Never>?
  @ObservationIgnored var forgetting: Task<Void, Never>?

  var rules: Rules { desk.door.rules }

  static func open(_ place: Rules.GraderPlace, _ desk: Desk) async -> Grader? {
    let rules = desk.door.rules
    guard let place = try? await rules.openOn(place, studentId: place.studentId),
      let shown = try? await rules.readGrader(place), let since = try? await desk.door.beginUndo()
    else { return nil }
    Task {
      try? await desk.door.lookForHandIns(place.classId)
      try? await desk.door.lookForQuizzes(place.classId)
    }
    return Grader(place, shown, since: since, desk)
  }

  private init(_ place: Rules.GraderPlace, _ shown: Rules.GraderShown, since: Double, _ desk: Desk) {
    (self.place, self.shown, self.since, self.desk) = (place, shown, since, desk)
    work = StudentWork(desk.door, shown)
  }

  var isInComment: Bool { if case .box(let box) = focus { box.isComment } else { false } }

  // MARK: Reading

  /// Something changed, here or on another device. It waits while a box is typed in.
  func read() async {
    inTurn { [self] in if typed == nil { await load(place) } }
    await turnsTaken()
  }

  /// The page for a student: their pair's or group's while they are in it, and that one's from then on, whoever leaves it.
  func open(on student: Door.StudentId, show: Rules.WhoShown? = nil) async {
    var from = place
    from.show = show ?? from.show
    if let next = try? await rules.openOn(from, studentId: student) { await load(next) }
  }

  func load(_ next: Rules.GraderPlace) async {
    do {
      guard let page = try await rules.readGrader(next) else { return isDone = true }
      // Before the page is drawn: no Undo stays up beside a grade it can't change.
      hasUndo = try await desk.door.canUndoSince(next.classId, since: since)
      if let change = told?.change, try await !desk.door.canUndo(change) { told = nil }
      // A comment is one student's own. The next keys must not go in the next one's, nor grade her.
      if page.cell != shown.cell, isInComment { focus = .page }
      (place, shown) = (next, page)
      work.follow(page, at: next)
      // Show has run out, and stays on All when another grade waits.
      if let on = page.show?.on { place.show = on }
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
    case .row(let row, let which):
      shown.cards.first { $0.rowId == row }?.comments.first { $0.which == which }?.text ?? ""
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
      if !Task.isCancelled { self?.rest() }
    }
  }

  /// Saves what is typed so far. The foot then says it isn't returned, while the box keeps its words and the keyboard.
  private func rest() {
    save()
    inTurn { [self] in await load(place) }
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
    case .row(let row, let which):
      tell(try? await rules.rowCommentLeft(cell, rowId: row, which: which, text: text))
    case .number(let window, let field):
      tell(try? await rules.numberLeft(cell, window: window, field: field, text: text))
    }
  }

  /// Puts words offered for a box in it, and saves them at once. The keyboard stays there.
  func take(_ text: String, in box: Box) {
    grey = ""
    let place = place
    inTurn { [self] in
      if let refused = (try? await rules.tooLong(text)) ?? nil { return tell(refused) }
      resting?.cancel()
      typed = Typed(box: box, place: place, text: text, was: text)
      await save(text, in: box, on: place)
      await load(self.place)
      if typed?.text == text { typed = nil }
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
    case .card(let row), .box(.row(let row, _)): row
    case .check(let check): shown.cards.first { $0.levels.contains { $0.checks.contains { $0.id == check } } }?.rowId
    default: nil
    }
  }

  /// The keyboard has gone somewhere: the box it was in is left.
  func went(to now: Focus?) {
    if now != focus { grey = "" }
    focus = now
    if let typed, now != .box(typed.box) { leave() }
  }

  /// Saves the box still being typed in, and waits for all that was asked: the app is quitting, or the teacher is
  /// signing out.
  func finish() async {
    leave()
    await turnsTaken()
  }

  // MARK: Under a criterion

  func isOpen(_ card: Rules.GraderCard) -> Bool { shown.checklistsOpen != flipped.contains(card.rowId) }
  func fold(_ card: Rules.GraderCard) { flipped.formSymmetricDifference([card.rowId]) }

  func isCommenting(_ card: Rules.GraderCard) -> Bool { commenting[card.rowId] == shown.cell.studentId }

  /// Opens the comment under a criterion with the cursor after its words, or shuts it and keeps them.
  func comment(on card: Rules.GraderCard) {
    if isCommenting(card) {
      commenting[card.rowId] = nil
      return went(to: .card(card.rowId))
    }
    commenting[card.rowId] = shown.cell.studentId
    opening = .row(card.rowId, .comment)
  }

  /// A comment's box is on screen. It takes the keyboard if it was just opened: SwiftUI gives it to nothing sooner.
  func hasOpened(_ box: Box) {
    guard opening == box else { return }
    opening = nil
    went(to: .box(box))
    Task {
      for _ in 0..<50 where editor?.string != text(in: box) { try? await Task.sleep(for: .milliseconds(10)) }
      startAtTheEnd()
    }
  }

  /// A box that is given the keyboard has all its words selected. In a comment the next letter would then take the
  /// place of every one.
  func startAtTheEnd() {
    guard let editor, (editor.delegate as? NSTextField)?.maximumNumberOfLines != 1 else { return }
    editor.setSelectedRange(NSRange(location: editor.string.utf16.count, length: 0))
  }
}
