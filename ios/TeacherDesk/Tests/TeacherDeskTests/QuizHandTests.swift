import Foundation
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// What a teacher gives one student by hand on a quiz: stored at once, and taken off the same way
/// (docs/plans/quizzes-parity.md, N to P).
@MainActor
struct QuizHandTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  // N8, N14, N16: a level pressed is stored at once, and pressed again it is gone. Excused is stored, hides the answers,
  // and comes off the same way.
  @Test func aLevelAndAStatusAreStoredAtOnceAndComeOff() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let model = try await QuizModel.sample(desk)
    let student = try #require(model.page?.student)
    let line = try #require(student.lines.first { !$0.buttons.isEmpty })
    try #require(line.buttons.allSatisfy { $0.state != .saved }, "The first student is graded already.")
    let page = SpokenWindow(
      QuizPage(desk: desk, link: QuizLink(classId: model.classId, id: model.id)).environment(desk))
    defer { page.close() }
    let cell = Door.Cell(classId: model.classId, studentId: student.id, assessmentId: model.id)
    func level() async throws -> Int? {
      try await desk.door.readMark(cell).levels[Door.RowId(rawValue: line.id)]?.level
    }
    let off = try #require(line.buttons.first { $0.state == .off })
    try await until { page.canPress(off.name) }
    try page.press(off.name)
    try await until { try await level() == off.level }
    try await until { page.canPress(off.name) }
    try page.press(off.name)
    try await until { try await level() == nil }

    let excused = try #require(student.statuses.first { $0.id == "excused" }).name
    try page.press(excused)
    try await until { try await desk.door.readMark(cell).status == .excused }
    try await model.read()
    #expect(model.page?.student?.answers.isEmpty == true && model.page?.student?.canReopen == false)
    try page.press(excused)
    try await until { try await desk.door.readMark(cell).status == nil }
    try await model.read()
    #expect(model.page?.student?.answers.isEmpty == false)
  }

  // P1, P2: Writes Later gives a day, Missing takes it off again, and the other way about.
  @Test func writesLaterAndMissingTakeEachOtherOff() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let model = try await QuizModel.sample(desk)
    let ids = try #require(model.page).picks.map { Door.StudentId(rawValue: $0.id) }
    for id in ids where model.page?.student?.statuses.contains(where: { $0.id == "later" }) != true {
      model.open(id)
      await model.finish()
    }
    let student = try #require(model.page?.student)
    try #require(student.statuses.contains { $0.id == "later" }, "Everyone sent it.")
    let cell = Door.Cell(classId: model.classId, studentId: student.id, assessmentId: model.id)
    func pick(_ status: String) async {
      model.act(on: student.id) { try await $0.quizStatusPicked($1, id: status) }
      await model.finish()
    }
    await pick("later")
    #expect(model.page?.student?.day.isEmpty == false)
    await pick("missing")
    #expect(model.page?.student?.day.isEmpty == true)
    #expect(try await desk.door.readMark(cell).status == .missing)
    await pick("later")
    #expect(model.page?.student?.day.isEmpty == false)
    #expect(try await desk.door.readMark(cell).status == nil)
    await pick("later")
    #expect(model.page?.student?.day.isEmpty == true)
  }

  // O8, O10, O11: a comment saves half a second after the last key and goes at once, and points of a student's own go
  // back to the key's.
  @Test func aCommentAndAStudentsOwnPointsAreKeptAndComeOff() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let model = try await QuizModel.sample(desk)
    let first = try #require(model.page?.student?.answers.first { $0.ownPoints != nil && $0.note.isEmpty })
    func now() -> Rules.QuizAnswerShown? { model.page?.student?.answers.first { $0.id == first.id } }
    let place = model.at(first.attemptId, first.id)
    model.boxes.binding(to: .note(place, onlyMe: first.isOnlyMe), saved: "").wrappedValue = "Look again"
    await model.finish()
    #expect(now()?.note == "Look again")
    model.act { try await $0.quizAnswerNoted(place, text: "", onlyMe: false) }
    await model.finish()
    #expect(now()?.note.isEmpty == true)

    let was = try #require(first.ownPoints)
    model.act { try await $0.quizAnswerStepped(place, step: was.canLess ? -1 : 1, box: model.was(was, isOwn: true)) }
    await model.finish()
    #expect(now()?.isChanged == true && now()?.figure != first.figure)
    model.act { try await $0.quizAnswerToKey(place) }
    await model.finish()
    #expect(now()?.isChanged == false && now()?.figure == first.figure)
  }
}

extension QuizModel {
  /// The sample class's quiz by competencies, with written answers, once they are here.
  static func sample(_ desk: Desk) async throws -> QuizModel {
    let classId = try #require(desk.classId)
    let asked = Rules.RowAsked(
      windowHeight: 800, top: 180, width: 1150, isStacked: false, seen: "", open: nil, isAdding: false, isOver: false)
    let inbox = try #require(try await desk.door.rules.readMiddleRow(classId, asked: asked).inbox)
    let quiz = try #require(inbox.view.stacks.first { $0.title == "Plant Growth Quick Check" })
    let model = QuizModel(desk, QuizLink(classId: classId, id: quiz.assessmentId))
    model.tryAgain()
    try await until { model.page != nil && model.hasAsked }
    return model
  }
}
