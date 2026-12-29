import Foundation
import Observation
import SwiftUI
import TeacherKit

/// A box on the page, by what is typed in it.
enum QuizBox: Hashable {
  /// An answer's points, and a row's.
  case answer(Door.AnswerAt, Rules.QuizBox)
  case row(Door.RowAt, Rules.QuizBox)
  case score(Door.StudentId)
  /// The Overall Comment.
  case comment(Door.StudentId)
  case note(Door.AnswerAt, onlyMe: Bool)
  case rowNote(Door.RowAt, onlyMe: Bool)
}

/// One quiz's page as it is on screen. Every mark, count and word is the page rules' (features/quizzes/mac), read in one
/// answer. What is pressed goes to them in the order it was.
@MainActor @Observable
final class QuizModel {
  let desk: Desk
  let classId: Door.ClassId
  let id: Door.AssessmentId
  /// What the page is on: the way of grading, whom, and the levels moved and not yet confirmed.
  private(set) var asked: Rules.QuizAsked
  private(set) var page: Rules.QuizPage?
  private(set) var title = ""
  private(set) var notice: Rules.QuizNotice?
  /// The answers were asked for, and came or didn't.
  private(set) var hasAsked = false
  /// What the last press has to say: "Updated 3 students.", or why it was not saved.
  private(set) var said = ""
  /// By Question, the one being read: at the top of the column.
  var seen: String?
  /// Those Show has meant since the page opened. Grading one takes nobody off the list.
  @ObservationIgnored private var held: [Door.StudentId] = []
  /// Whose answers it opened on. They stay open while theirs is the grade being given.
  @ObservationIgnored private var first: Door.StudentId?
  /// The answer to go to, once it is on screen.
  var goingTo: String?
  let talking: Talking
  let boxes = SavedBoxes<QuizBox>()
  @ObservationIgnored private var turn: Task<Void, Never>?
  /// How much of what was pressed is still to be done.
  @ObservationIgnored private var waiting = 0
  @ObservationIgnored private var statusPressed = Date.distantPast

  private static let again = Duration.seconds(120)

  init(_ desk: Desk, _ link: QuizLink) {
    (self.desk, classId, id) = (desk, link.classId, link.id)
    asked = Rules.QuizAsked(
      view: link.view, student: link.student, tryPicked: 0, onlyChanged: link.onlyChanged, show: link.show.rawValue,
      held: [], steps: [])
    seen = link.question.isEmpty ? nil : link.question
    talking = Talking(desk)
    boxes.save = { [weak self] in try await self?.save($0, $1) ?? "" }
  }

  var rules: Rules { desk.door.rules }

  /// The quiz's id: one just made has another once it has saved.
  private func now() async -> Door.AssessmentId { (try? await desk.door.assessmentIdNow(id)) ?? id }

  // MARK: Reading

  func read() async throws {
    let (asked, id) = (asked, await now())
    let title = try await rules.readQuizTitle(classId, assessmentId: id)
    var on = asked
    (on.held, on.student) = (held, asked.student ?? first)
    let page = try await rules.readQuizPage(classId, assessmentId: id, asked: on)
    guard !Task.isCancelled, asked == self.asked else { return }
    if self.title != title { self.title = title }
    if let page {
      held = page.held
      if first == nil { first = page.student?.id }
    }
    if self.page != page { self.page = page }
  }

  /// Asks for the answers as the page opens, and again every two minutes while it is in use.
  func look(isActive: Bool) async {
    guard !desk.isLocked else { return }
    var isFirst = !hasAsked
    while !Task.isCancelled {
      if isFirst || isActive {
        let came = try? await desk.door.loadQuizAnswers(classId, assessmentId: await now())
        // One that doesn't come later leaves what is here as it is, and the next may.
        if let came, isFirst || came == .here { await hear(came) }
      }
      isFirst = false
      try? await Task.sleep(for: Self.again)
    }
  }

  private func hear(_ came: Door.QuizAnswersCame) async {
    let notice = (try? await rules.quizNotice(came)) ?? nil
    guard !Task.isCancelled else { return }
    (self.notice, hasAsked) = (notice, true)
    try? await read()
  }

  func tryAgain() {
    (notice, hasAsked) = (nil, false)
    Task {
      try? await desk.door.trySavingAgain()
      if let came = try? await desk.door.loadQuizAnswers(classId, assessmentId: await now()) { await hear(came) }
    }
  }

  // MARK: Going

  /// The box being typed in is saved first, for the student it was typed for.
  func go(_ change: @escaping (inout Rules.QuizAsked) -> Void) {
    inTurn { [self] in
      await boxes.finish()
      let was = asked
      change(&asked)
      if asked != was { try? await read() }
    }
  }

  func open(_ view: Rules.QuizView) {
    first = nil
    go { ($0.view, $0.student, $0.tryPicked) = (view, nil, 0) }
  }

  /// On a student, and at one of their answers.
  func open(_ student: Door.StudentId, at question: String = "") {
    go { ($0.view, $0.student, $0.tryPicked) = (.student, student, 0) }
    if !question.isEmpty { inTurn { [self] in goingTo = question } }
  }

  func open(question: String) { seen = question }
  func showAll() { go { ($0.onlyChanged, $0.show) = (false, Rules.WorkShow.all.rawValue) } }

  /// A suggested level moved by a step, or back to what was suggested. Nothing is saved until Confirm.
  func step(_ line: Rules.QuizGradeLine, of student: Door.StudentId, to at: Double) {
    let competency = Door.CompetencyId(rawValue: line.id)
    go {
      $0.steps.removeAll { $0.studentId == student && $0.competencyId == competency }
      if at != line.plainStep {
        $0.steps.append(Door.QuizStep(studentId: student, competencyId: competency, at: at))
      }
    }
  }

  // MARK: Doing

  func inTurn(_ work: @escaping @MainActor () async -> Void) {
    let last = turn
    waiting += 1
    turn = Task {
      await last?.value
      await work()
      waiting -= 1
    }
  }

  /// Saves at once, and shows what it did. A box still being typed in is saved first.
  func act(_ work: @escaping @MainActor (Rules) async throws -> String) {
    inTurn { [self] in
      await boxes.finish()
      try? await doNow(work)
    }
  }

  private func doNow(_ work: @MainActor (Rules) async throws -> String) async throws {
    said = ""
    said = try await work(rules)
    try? await read()
  }

  /// What asks first. `clears`: the levels moved are saved with it.
  func ask(clears: Bool = false, _ start: @escaping @MainActor (Rules, Door.AssessmentId) async throws -> String) {
    inTurn { [self] in
      await boxes.finish()
      let id = await now()
      let end = await talking.follow { try await start($0, id) }
      guard !end.isEmpty else { return }
      if clears { asked.steps = [] }
      said = end == "done" || end == "failed" ? "" : end
      try? await read()
    }
  }

  /// With every step pressed before it: the last may still be waiting its turn.
  func confirm() {
    ask(clears: true) { [self] in try await $0.quizConfirming(classId, assessmentId: $1, steps: asked.steps) }
  }
  func update() { ask { [classId] in try await $0.quizUpdating(classId, assessmentId: $1) } }
  func giveBack() { ask { [classId] in try await $0.quizReturning(classId, assessmentId: $1) } }
  func showAnswers() { ask { [classId] in try await $0.quizShowing(classId, assessmentId: $1) } }
  func reopen(_ student: Door.StudentId) {
    ask { [classId] in try await $0.quizReopening(classId, assessmentId: $1, studentId: student) }
  }

  /// Missing, Excused, Late or Writes Later, on or off. A second press straight after the first counts for nothing
  /// (docs/decisions/2026-12-24-a-double-click-counts-once.md, 3).
  func pick(status: String, for student: Door.StudentId) {
    guard Date.now.timeIntervalSince(statusPressed) > 1 / 3 else { return }
    statusPressed = .now
    act(on: student) { try await $0.quizStatusPicked($1, id: status) }
  }

  func undoConfirm() {
    act { [self] in try await $0.quizConfirmUndone(classId, assessmentId: await now()) }
  }

  /// One of the ways to let the right answers go: a student's answers to read, or something saved for them.
  func choose(_ way: Rules.QuizWay) {
    if way.id.hasPrefix("open|") { return open(Door.StudentId(rawValue: String(way.id.dropFirst(5)))) }
    act { [self] in try await $0.quizWayChosen(classId, assessmentId: await now(), way: way.id) }
  }

  func act(
    on student: Door.StudentId, _ work: @escaping @MainActor (Rules, Door.Cell) async throws -> String
  ) {
    act { [self] rules in
      try await work(rules, Door.Cell(classId: classId, studentId: student, assessmentId: await now()))
    }
  }

  // MARK: Keys

  /// Whom the last press led to, once they are here. A key typed fast is for them, not for the one still on screen.
  private var reached: Rules.StudentShown? {
    guard page?.view == .student, let student = page?.student else { return nil }
    return asked.student == nil || asked.student == student.id ? student : nil
  }

  private func show(_ student: Door.StudentId) async {
    await boxes.finish()
    let was = asked
    (asked.view, asked.student, asked.tryPicked) = (.student, student, 0)
    if asked != was { try? await read() }
  }

  /// ↑ and ↓, over the students.
  func move(_ by: Int) {
    inTurn { [self] in
      guard let student = reached, let picks = page?.picks,
        let at = picks.firstIndex(where: { $0.id == student.id.rawValue }), picks.indices.contains(at + by)
      else { return }
      await show(Door.StudentId(rawValue: picks[at + by].id))
    }
  }

  /// C and I mark a Complete/Incomplete quiz, and go on to the next student not marked. False where they do nothing.
  func mark(_ isComplete: Bool) -> Bool {
    guard page?.view == .student, waiting > 0 || page?.student?.afterMark != nil else { return false }
    inTurn { [self] in
      guard let student = reached, let next = student.afterMark else { return }
      await boxes.finish()
      let cell = Door.Cell(classId: classId, studentId: student.id, assessmentId: await now())
      try? await doNow { try await $0.quizMarkPicked(cell, isComplete: isComplete) }
      await show(next)
    }
    return true
  }

  func say(_ words: String) { said = words }

  // MARK: Boxes

  func at(_ attempt: Door.AttemptId, _ question: String) -> Door.AnswerAt {
    Door.AnswerAt(
      classId: classId, assessmentId: id, attemptId: attempt, questionId: Door.QuestionId(rawValue: question))
  }
  func at(row: String, _ question: String) -> Door.RowAt {
    Door.RowAt(
      classId: classId, assessmentId: id, questionId: Door.QuestionId(rawValue: question), rowId: row)
  }
  func at(question: String) -> Door.QuestionAt {
    Door.QuestionAt(classId: classId, assessmentId: id, questionId: Door.QuestionId(rawValue: question))
  }

  /// Return in a row's points goes on to the first answer still empty, down every question.
  func nextEmpty(after place: Door.RowAt) -> QuizBox? {
    for question in page?.questions ?? [] {
      let rows = question.rows.flatMap(\.others) + question.once
      for row in rows where row.points?.text.isEmpty == true {
        let next = at(row: row.id, question.id)
        if next != place, let points = row.points { return .row(next, was(points)) }
      }
    }
    return nil
  }

  /// Nothing refused stays in its box, as on the web: what is saved shows again, and the page says why.
  private func save(_ box: QuizBox, _ typed: String) async throws -> String {
    let id = await now()
    try await doNow { [classId] rules in
      switch box {
      case .answer(let at, let was): try await rules.quizAnswerTyped(at, typed: typed, box: was)
      case .row(let at, let was): try await rules.quizRowTyped(at, typed: typed, box: was)
      case .score(let student):
        try await rules.quizScoreTyped(
          Door.Cell(classId: classId, studentId: student, assessmentId: id), typed: typed)
      case .comment(let student):
        try await rules.quizCommented(
          Door.Cell(classId: classId, studentId: student, assessmentId: id), text: typed)
      case .note(let at, let onlyMe): try await rules.quizAnswerNoted(at, text: typed, onlyMe: onlyMe)
      case .rowNote(let at, let onlyMe): try await rules.quizRowNoted(at, text: typed, onlyMe: onlyMe)
      }
    }
    return ""
  }

  /// Saves what is in a box, and waits for all that was pressed.
  func finish() async {
    await boxes.finish()
    await turn?.value
  }
}
