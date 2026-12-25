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
    /// The line of one student of a group who is graded on a row on their own.
    case line(Door.RowId, Door.StudentId)
    case check(Door.CheckId)
    case box(Box)
    /// The handle between the work and the grading.
    case edge
  }

  enum Box: Hashable {
    case score, comment
    /// A comment on one criterion or competency, or one student's own there.
    case row(Door.RowId, Door.RowComment, Door.StudentId? = nil)
    case number(Door.WindowKey, Door.ReadingField)
    case reportNote
    /// The answer to a student's reflection. It goes only when it is sent.
    case answer(String)

    var isComment: Bool {
      switch self {
      case .comment, .row, .reportNote, .answer: true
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
  /// The levels pressed and not saved yet, in order. Each shows at once; what is stored then takes its place.
  @ObservationIgnored private var given: [Given] = []
  /// The levels last pressed.
  var pressed: Pressed?
  /// Said over the page for a while, whoever is on the page by then.
  var told: Rules.GraderTold?
  /// What a Return or a Take Back asks before it goes on.
  var asked: MenuQuestion?
  /// Return for Revision, while it asks what to fix.
  var revising: Revising?
  /// Print Rubrics or Print Scores, open over the Grader.
  var printing: PrintWork?
  /// The rubric's editor is over it, and this is what asks for it.
  var editingRubric: Talking?
  /// All Caught Up, after the last student of a run through the Inbox.
  var caughtUp: Rules.CaughtUp?
  /// Answers to a reflection, half written, for as long as the Grader is open.
  var answers: [String: String] = [:]
  /// Steps asked for and not finished: a key pressed meanwhile is for the student who is coming.
  var stepping = 0
  /// What the keys pressed so far do.
  @ObservationIgnored var keysKnown: [GraderKeyAsked: Rules.GraderKey] = [:]
  /// Something was saved since the page was read.
  @ObservationIgnored var isBehind = false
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
  var flipped: Set<Door.RowId> = []
  /// Whose comment is open under each criterion. The next student's is shut.
  var commenting: [Door.RowId: Door.StudentId] = [:]
  /// The one just opened, until its box is on screen.
  @ObservationIgnored var opening: Box?
  /// The comment offered that shows whole in grey in the empty box, and all the box offers.
  var grey = ""
  @ObservationIgnored var offered: [String] = []
  /// What was pressed to open it, on the screen: it grows from there.
  @ObservationIgnored var from: NSRect?
  /// Keys pressed before it was on screen.
  @ObservationIgnored var early: [GridKey] = []
  /// What takes its keys, in the order pressed.
  @ObservationIgnored weak var keys: GraderKeys.KeyTaker?
  /// The window it is in. Another can have a box of its own, as Settings does.
  private var window: NSWindow? { keys?.window }
  /// The last mouse press was one whose second, in a double click, counts too: on ‹ or ›, or in a box.
  @ObservationIgnored var countsTwice = false
  /// The box being typed in, as AppKit has it. A note or a comment on the work has its own keys.
  var editor: NSTextView? {
    guard let text = window?.firstResponder as? NSTextView, !work.isWriting else { return nil }
    return work.look.scroll.map(text.isDescendant(of:)) == true ? nil : text
  }
  /// From the page's edge to what is on it, and in a card. The work gives its edges to the level names.
  var side: CGFloat { work.isBeside && !work.edge.isStacked ? Look.space3 : Look.space4 }
  /// How wide the grading is, inside the page's edges.
  var width: CGFloat = 928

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
    guard let page = (try? await rules.openPage(place)) ?? nil else { return nil }
    Task {
      try? await desk.door.lookForHandIns(place.classId)
      try? await desk.door.lookForQuizzes(place.classId)
    }
    return Grader(page.place, page.shown, since: page.since, desk)
  }

  private init(_ place: Rules.GraderPlace, _ shown: Rules.GraderShown, since: Double, _ desk: Desk) {
    (self.place, self.shown, self.since, self.desk) = (place, shown, since, desk)
    work = StudentWork(desk, shown)
    // At a recording's end the keyboard goes to the first criterion with no level, unless the teacher is typing.
    work.listening.hasEnded = { [weak self] in
      guard let self, editor == nil, !work.isWriting else { return }
      let next = self.shown.cards.first { !$0.levels.contains { $0.isChosen } }
      if let next { focus = .card(next.rowId) }
    }
  }

  var isInComment: Bool { if case .box(let box) = focus { box.isComment } else { false } }

  // MARK: Reading

  /// Something changed, here or on another device. It waits while a box is typed in.
  func read() async {
    inTurn { [self] in if typed == nil { await readAgain() } }
    await turnsTaken()
  }

  /// The page for a student: their pair's or group's while they are in it, and that one's from then on, whoever leaves it.
  func open(on student: Door.StudentId, show: Rules.WhoShown? = nil) async {
    var from = place
    from.show = show ?? from.show
    await load(from, on: student)
  }

  /// The page as it is now, unless who is next has been asked for: that reads it, and all that was saved by then.
  func readAgain() async { if stepping == 0 { await load(place) } else { isBehind = true } }

  /// The page as it is now, or a student's.
  func load(_ from: Rules.GraderPlace, on student: Door.StudentId? = nil) async {
    let change = told?.change
    do { take(try await rules.readPage(from, studentId: student, since: since, told: change), change) } catch {}
    // An error is the engine stopping: the page is going.
  }

  /// Where ‹ or › goes from the grades saved by now. The page there shows at once when it is the same piece's.
  func read(_ way: Int) async -> Rules.GraderStep? {
    let change = told?.change
    guard let to = try? await rules.stepPage(place, way: way, since: since, told: change) else { return nil }
    let isElsewhere = to.step.studentId == nil || to.step.piece != nil || to.step.isFinish
    if isElsewhere { return to.step }
    take(to.page, change)
    return nil
  }

  /// Shows the page that was read. With none there is nothing there to grade any more, and the Grader closes.
  private func take(_ read: Rules.GraderPage?, _ change: Door.ChangeId?) {
    guard let read else { return isDone = true }
    isBehind = false
    let page = given.reduce(read.shown) { $1.on($0) }
    // Before the page is drawn: no Undo stays up beside a grade it can't change.
    hasUndo = read.hasUndo
    if !read.toldStands, told?.change == change { told = nil }
    // A comment is one student's own. The next keys must not go in the next one's, nor grade her.
    if page.cell != shown.cell {
      letGo()
      if isInComment { focus = .page }
    }
    (place, shown) = (read.place, page)
    work.follow(page, at: place)
    // Show has run out, and stays on All when another grade waits.
    if let on = page.show?.on { place.show = on }
  }

  /// Shows a level as pressed, and takes it off the list once it is saved or refused: the page is then read as it is.
  func show(_ level: Given) {
    given.append(level)
    shown = level.on(shown)
  }
  func settled(_ level: Given) { given.removeAll { $0 == level } }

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
    if case .answer(let id) = box { return answers[id] ?? "" }
    if let typed, typed.box == box, typed.place == place { return typed.text }
    return saved(in: box)
  }

  func saved(in box: Box) -> String {
    switch box {
    case .score: shown.score?.text ?? ""
    case .comment: shown.comment?.text ?? ""
    case .row(let row, let which, let student):
      card(row, of: student)?.comments.first { $0.which == which }?.text ?? ""
    case .number(_, let field):
      shown.benchmark?.measures.flatMap(\.boxes).first { $0.field == field }?.text ?? ""
    case .reportNote: shown.reportNote?.text ?? ""
    case .answer: ""
    }
  }

  /// The box no longer holds what is saved.
  var isTyped: Bool { typed.map { $0.text != saved(in: $0.box) } ?? false }

  /// What a box now holds. `was` is what it held when it was drawn, on the page it was drawn for.
  func type(_ text: String, was: String, in box: Box, on drawn: Rules.GraderPlace) {
    if case .answer(let id) = box { return answers[id] = text }
    guard text != (drawn == place ? self.text(in: box) : was) else { return }
    if let typed, typed.box != box || typed.place != drawn {
      leaveBox()
      self.typed = nil
    }
    typed = Typed(box: box, place: drawn, text: text, was: typed?.was ?? was)
    resting?.cancel()
    // The page has gone on to the next student since: nothing will leave this box again.
    if drawn != place { return leaveBox() }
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

  /// Saves the box being typed in, for the student it was typed for, and a note half typed on the work.
  func leave() {
    if let kept = work.look.leaveNote() { inTurn { await kept.value } }
    leaveBox()
  }

  private func leaveBox() {
    resting?.cancel()
    guard typed != nil else { return }
    save()
    inTurn { [self] in
      // Read before the box lets go of its words, so it never shows the old ones between.
      await readAgain()
      if !isBehind { letGo() }
    }
  }

  /// The box lets go of words that are saved.
  func letGo() { if typed?.text == typed?.was { typed = nil } }

  private func save() {
    guard let typed, typed.text != typed.was else { return }
    self.typed?.was = typed.text
    inTurn { [self] in
      do { try await save(typed.text, in: typed.box, on: typed.place) } catch {
        // Still in its box: what could not be saved goes with the next try.
        if let now = self.typed, now.box == typed.box, now.place == typed.place, now.was == typed.text {
          self.typed?.was = typed.was
        }
      }
    }
  }

  /// To the grade that page is on by now: a group's goes to those still in it, and one that is gone takes nothing.
  private func save(_ text: String, in box: Box, on place: Rules.GraderPlace) async throws {
    let now =
      if case .row(let row, _, let student) = box {
        try await rules.rowCellNow(place, rowId: row, memberId: student)
      } else {
        try await rules.cellNow(place)
      }
    guard let cell = now else { return tell(try? await rules.notSaved()) }
    switch box {
    case .score: tell(try await rules.scoreLeft(cell, text: text))
    case .comment: tell(try await rules.commentLeft(cell, text: text))
    case .row(let row, let which, _):
      tell(try await rules.rowCommentLeft(cell, rowId: row, which: which, text: text))
    case .number(let window, let field):
      tell(try await rules.numberLeft(cell, window: window, field: field, text: text))
    case .reportNote: tell(try await rules.reportNoteLeft(cell, text: text))
    case .answer: break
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
      do { try await save(text, in: box, on: place) } catch {
        typed?.was = ""  // still in its box, to go again
        return
      }
      await load(self.place)
      if typed?.text == text { typed = nil }
    }
  }
}

/// Where the keyboard goes.
extension Grader {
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
    case .card(let row), .line(let row, _), .box(.row(let row, _, _)): row
    case .check(let check): shown.cards.first { $0.levels.contains { $0.checks.contains { $0.id == check } } }?.rowId
    default: nil
    }
  }

  /// The keyboard has gone somewhere: the box it was in is left.
  func went(to now: Focus?) {
    if now != focus { grey = "" }
    focus = now
    if let typed, now != .box(typed.box) { leaveBox() }
  }

  /// Saves the box still being typed in, and waits for all that was asked: the app is quitting, or the teacher is
  /// signing out.
  func finish() async {
    leave()
    await turnsTaken()
    await work.listening.leave()
  }
}

extension Grader {
  /// A row's card, or one student's own on it.
  func card(_ row: Door.RowId, of student: Door.StudentId? = nil) -> Rules.GraderCard? {
    let card = shown.cards.first { $0.rowId == row }
    guard let student else { return card }
    return card?.own?.lines.first { $0.studentId == student }?.card
  }
}
