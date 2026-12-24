import Foundation
import TeacherKit

/// What the page's buttons and menus do. What a line of a card's menu does is the page rules' to say
/// (features/assignments/mac/menu.ts): this does the lines that open something.
extension AssignmentsModel {
  func expand(_ isOpen: Bool) {
    change { [weak self] in try await $0.openOnly($1, open: isOpen ? self?.cards.map(\.id) ?? [] : []) }
  }

  /// A line of a card's menu. Answers the page of today's FullVision it opens.
  func choose(_ line: String, on card: Rules.WorkCard) -> URL? {
    switch line {
    case "results": results(of: card.id)
    case "print":
      if card.isBenchmark {
        printSheet(card.id)
      } else {
        over = .print(PrintWork(classId: classId, assessmentId: card.id))
      }
    case "viewAs": viewAs(card.id)
    case "addWork": desk.place = .addWork(card.id)
    case "changeGroups": over = .change(card.id, asked: nil)
    case "workWall": wall = WorkWall(desk, classId, card.id)
    case "byCompetencies":
      change { try await $0.pressByCompetency(try await $0.openCard($1, id: card.id), id: card.id) }
    case "byRubric": change { try await $0.pressByCompetency($1, id: card.id) }
    case "edit": desk.editAssessment(card.id)
    case "copy": desk.editAssessment(card.id, atClasses: true)
    case "today": return today(open: card)
    case "delete": delete(card.id)
    default: act { [classId] in try await $0.cardMenuChose(classId, id: card.id, line: line, isSure: $1) }
    }
    return nil
  }

  /// As the student picked in the class list, or the first.
  private func viewAs(_ id: Door.AssessmentId) {
    Task {
      let students = (try? await desk.door.readStudents(classId, order: .lastName)) ?? []
      guard previewing == nil, let one = students.first(where: { $0.id == student }) ?? students.first else { return }
      previewing = StudentPreview(desk, classId, one, work: id)
    }
  }

  func results(of id: Door.AssessmentId) { inTurn { [self] in await results.open(work(id)) } }

  private func work(_ id: Door.AssessmentId) -> Rules.Work {
    Rules.Work(classId: classId, assessmentId: id, shown: grading[id]?.blocks.map(\.studentId) ?? [])
  }

  func bring(_ asked: Rules.BringAsked) {
    over = nil
    Task { await talking.follow { [classId] in try await $0.workBrought(classId, asked: asked) } }
  }

  /// The same work in another of the teacher's classes.
  func open(_ copy: Door.CopyThere) {
    desk.openWork(WorkLink(classId: copy.classId, open: copy.assessmentId))
  }

  // MARK: Modules

  func addModule() { inTurn { [self] in made = (try? await desk.door.addModule(classId)) ?? nil } }

  func rename(_ id: Door.ModuleId, to typed: String) {
    made = nil
    inTurn { [self] in try? await desk.door.renameModule(classId, id: id, typed: typed) }
  }

  func colour(_ id: Door.ModuleId, _ colour: String) {
    inTurn { [self] in try? await desk.door.colourModule(classId, id: id, colour: colour) }
  }

  /// Asks first. Its work stays, in no module.
  func delete(_ id: Door.ModuleId) {
    act { [classId] in try await $0.moduleDeleteChosen(classId, id: id, isSure: $1) }
  }

  func move(_ id: Door.ModuleId, to place: Int) {
    inTurn { [self] in try? await desk.door.moveModule(classId, id: id, place: Double(place)) }
  }

  // MARK: The Grader

  /// Grade Submissions: it opens on the first whose work waits, with Show on To Grade over the whole class.
  func gradeWaiting(_ card: Rules.WorkCard) {
    guard let first = card.toGrade.first else { return }
    grade(card.id, from: first, only: card.toGrade, isWaiting: true)
  }

  /// Opens it on a card's work, on this student, to go through those the card is for. What is typed is saved first.
  func grade(
    _ id: Door.AssessmentId, from student: Door.StudentId? = nil, only: [Door.StudentId]? = nil,
    isWaiting: Bool = false
  ) {
    guard grader == nil else { return }
    inTurn { [self] in
      await boxes.finish()
      // Grade Submissions lists on the quiz's page those Show means. A press on one student's score lists everyone.
      let show = only == nil ? .all : page?.asked.show ?? .all
      if await desk.opensQuiz(classId, id, on: student, show: show) { return }
      let shown = cards.first { $0.id == id }?.students
      var order = only ?? []
      if isWaiting { order = ((try? await desk.door.readStudents(classId, order: .lastName)) ?? []).map(\.id) }
      if only == nil { order = (try? await rules.cardOrder(classId, assessmentId: id, shown: shown)) ?? [] }
      guard let first = student ?? order.first else { return }
      let place = Rules.GraderPlace(
        classId: classId, assessmentId: id, studentId: first, order: order, byGroup: false, opened: nil,
        show: isWaiting ? .toGrade : .all)
      grader = await Grader.open(place, desk)
    }
  }

  func graded(_ grader: Grader) {
    inTurn { [self] in
      await grader.finish()
      try? await read()
      if let told = grader.told {
        tell(Rules.WorkTold.of(words: told.words, lasts: 10_000, change: told.change, isReturn: false))
      }
    }
  }

  // MARK: Today's FullVision, for what isn't built here yet

  func today(open card: Rules.WorkCard) -> URL { today(URLQueryItem(name: "open", value: card.id.rawValue)) }

  private func today(_ more: URLQueryItem...) -> URL {
    Today.at("/assignments", [URLQueryItem(name: "course", value: classId.rawValue)] + more)
  }
}

/// The page Class Results is beside, for its buttons.
@MainActor
protocol ResultsBeside: AnyObject {
  var canGradeFromResults: Bool { get }
  func gradeFromTop(_ assessmentId: Door.AssessmentId, fromResults: Bool)
  func markUnmarked(_ action: Rules.TitleAction)
  func observeListed(_ students: [Door.StudentId])
}

extension GradebookModel: ResultsBeside {
  var canGradeFromResults: Bool { shown?.sheet.rows.isEmpty == false }
}

extension AssignmentsModel: ResultsBeside {
  var canGradeFromResults: Bool { results.work != nil }

  func gradeFromTop(_ assessmentId: Door.AssessmentId, fromResults: Bool) { grade(assessmentId) }

  /// Mark Missing or Mark Excused, on everyone listed as Unmarked.
  func markUnmarked(_ action: Rules.TitleAction) {
    inTurn { [self] in
      await boxes.finish()
      guard let work = results.work, let list = results.shown?.lists.first(where: \.hasMarking) else { return }
      let unmarked = Rules.Work(
        classId: work.classId, assessmentId: work.assessmentId, shown: list.students.map(\.student.id))
      guard let told = (try? await rules.titleChose(unmarked, action: action))?.told else { return }
      tell(Rules.WorkTold.of(words: told.words, lasts: 10_000, change: told.undoes?.change, isReturn: false))
    }
  }

  func observeListed(_ students: [Door.StudentId]) {
    guard let work = results.work else { return }
    inTurn { [self] in
      await boxes.finish()
      let about = Rules.Subject(
        classId: work.classId, studentIds: students, workId: work.assessmentId, canChange: true)
      observing = await Observing.open(about, desk)
    }
  }

  /// Who was flagged from Add Observation is said.
  func observed(_ note: Observing) {
    let flagged = note.flagged
    guard !flagged.isEmpty else { return }
    inTurn { [self] in
      guard let words = try? await rules.flaggedWords(flagged) else { return }
      tell(Rules.WorkTold.of(words: words, lasts: 10_000, change: nil, isReturn: false))
    }
  }
}

extension Rules.WorkCard {
  /// A reading benchmark, which prints a sheet for the class.
  var isBenchmark: Bool { chips.contains { $0.name == Rules.AssignmentsLabels.dibels } }
}

extension Rules.WorkFolder {
  /// Work in no module.
  static let ungrouped = "__none__"
  var isUngrouped: Bool { key == Self.ungrouped }
}

/// One student at a time, picked in the class list.
extension AssignmentsModel {
  func pick(_ student: Door.StudentId?) {
    justPicked = student
    leaveCard()
    change { try await $0.pickStudent($1, student: student) }
  }

  /// The same name pressed again goes back to the class. The press that picked it is not another.
  func pressAgain(_ student: Door.StudentId) {
    if justPicked == student { return justPicked = nil }
    if self.student == student { pick(nil) }
  }

  /// To the next student in the list as it is searched, or the one before.
  func step(_ by: Int) -> Bool {
    guard let student, let at = order.firstIndex(of: student), order.indices.contains(at + by) else { return false }
    leaveCard()
    change { [next = order[at + by]] in try await $0.pickStudent($1, student: next) }
    return true
  }

  /// What is still typed is saved for whom it was typed.
  private func leaveCard() { Task { await boxes.finish() } }
}
