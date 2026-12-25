import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// What a teacher gives one student by hand on a quiz: stored at once, and taken off the same way
/// (docs/plans/quizzes-parity.md, N to P).
@MainActor @Suite(.inTime)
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
    // Pressed again, not a double click, which counts once.
    try await Task.sleep(for: .milliseconds(400))
    try page.press(excused)
    try await until { try await desk.door.readMark(cell).status == nil }
    try await model.read()
    #expect(model.page?.student?.answers.isEmpty == false)
  }

  /// The first student's page, with a level that is not on.
  private struct Leveled {
    let page: SpokenWindow
    let name: String
    let level: Int
    let place: NSPoint
    let saved: () async throws -> Int?
  }

  private func leveled() async throws -> Leveled {
    let desk = try await PageInWindow.demoDesk(mac)
    let model = try await QuizModel.sample(desk)
    let student = try #require(model.page?.student)
    let line = try #require(student.lines.first { !$0.buttons.isEmpty })
    let page = SpokenWindow(
      QuizPage(desk: desk, link: QuizLink(classId: model.classId, id: model.id)).environment(desk))
    let cell = Door.Cell(classId: model.classId, studentId: student.id, assessmentId: model.id)
    let off = try #require(line.buttons.first { $0.state == .off })
    try await until { page.canPress(off.name) }
    return Leveled(page: page, name: off.name, level: off.level, place: try page.middle(of: off.name)) {
      try await desk.door.readMark(cell).levels[Door.RowId(rawValue: line.id)]?.level
    }
  }

  // N8: the second press of a double click leaves the level on. One of its own takes it off.
  @Test func aDoubleClickOnALevelCountsOnce() async throws {
    let at = try await leveled()
    defer { at.page.close() }
    try at.page.window.click(at: at.place, 1)
    try await until { try await at.saved() == at.level }
    try await Task.sleep(for: .milliseconds(400))
    try at.page.window.click(at: at.place, 2)
    // Nothing is to come of it, so it is given the time that something would take.
    try await Task.sleep(for: .milliseconds(800))
    #expect(try await at.saved() == at.level)
    try at.page.window.click(at: at.place, 1)
    try await until { try await at.saved() == nil }
  }

  @Test("On a Mac that stood still, the end of the first click says nothing of the second")
  func clicksThatPiledUpCountOnce() async throws {
    let at = try await leveled()
    defer { at.page.close() }
    let send = { (type: NSEvent.EventType, count: Int) in
      NSApplication.shared.sendEvent(try at.page.window.mouse(type, at: at.place, count))
    }
    // All that came while it stood still comes at once, and what the first left to do is done before the second is up.
    try send(.leftMouseDown, 1)
    try send(.leftMouseUp, 1)
    try send(.leftMouseDown, 2)
    // No longer than that takes: other tests click too, and theirs would come between.
    await withCheckedContinuation { done in DispatchQueue.main.async { done.resume() } }
    try send(.leftMouseUp, 2)
    try await Task.sleep(for: .milliseconds(800))
    #expect(try await at.saved() == at.level)
  }

  @Test("A press of VoiceOver's right after a double click counts", arguments: [true, false])
  func aPressAfterADoubleClickCounts(isHeardComingUp: Bool) async throws {
    let at = try await leveled()
    defer { at.page.close() }
    // In no window of the app's: a real one would follow the mouse, and wait for it. A second old, so that no other
    // test's press is taken for part of it.
    let send = { (type: NSEvent.EventType) in
      NSApplication.shared.sendEvent(
        try #require(
          NSEvent.mouseEvent(
            with: type, location: .zero, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime - 1,
            windowNumber: 0, context: nil, eventNumber: 0, clickCount: 2, pressure: 1)))
    }
    try send(.leftMouseDown)
    // A text box follows the mouse by itself, and its coming up is not heard.
    if isHeardComingUp { try send(.leftMouseUp) }
    try await Task.sleep(for: .milliseconds(100))
    try at.page.press(at.name)
    try await until { try await at.saved() == at.level }
  }

  // Confirm pressed straight after Step Up saves the step: Developing stepped up once is Developing+.
  @Test func confirmStraightAfterAStepSavesTheStep() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let model = try await QuizModel.sample(desk)
    let student = try #require(model.page?.student)
    let line = try #require(
      student.lines.first { line in
        line.canStep && line.buttons.contains { $0.level == 2 && $0.state == .suggested }
      }, "No level is suggested as Developing.")
    model.step(line, of: student.id, to: line.step + 1)
    model.confirm()
    try await until { model.talking.asked != nil }
    model.talking.answer(try #require(model.talking.asked), Door.TalkAnswer(button: "yes", on: [], picked: [:]))
    await model.finish()
    let cell = Door.Cell(classId: model.classId, studentId: student.id, assessmentId: model.id)
    let saved = try await desk.door.readMark(cell).levels[Door.RowId(rawValue: line.id)]
    #expect(saved?.level == 2 && saved?.plusMinus == 1)
  }

  // A double click on Excused leaves the student excused.
  @Test func aDoubleClickOnExcusedLeavesItOn() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let model = try await QuizModel.sample(desk)
    let student = try #require(model.page?.student)
    model.pick(status: "excused", for: student.id)
    model.pick(status: "excused", for: student.id)
    await model.finish()
    let cell = Door.Cell(classId: model.classId, studentId: student.id, assessmentId: model.id)
    #expect(try await desk.door.readMark(cell).status == .excused)
  }

  /// The first student who never sent it, open.
  private func notSent(_ model: QuizModel) async throws -> Rules.StudentShown {
    let picks = try #require(model.page).picks
    for pick in picks where model.page?.student?.statuses.contains(where: { $0.id == "later" }) != true {
      model.open(Door.StudentId(rawValue: pick.id))
      await model.finish()
    }
    let student = try #require(model.page?.student)
    try #require(student.statuses.contains { $0.id == "later" }, "Everyone sent it.")
    return student
  }

  // N17: one who never sent it, whose work was on paper, is given a level, which is stored as the teacher pressed it.
  @Test func oneWhoNeverSentItIsGivenALevel() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let model = try await QuizModel.sample(desk)
    let student = try await notSent(model)
    let cell = Door.Cell(classId: model.classId, studentId: student.id, assessmentId: model.id)
    #expect(try await desk.door.readMark(cell).levels.isEmpty)
    let line = try #require(student.lines.first, "There is no level to press.")
    let page = SpokenWindow(
      QuizPage(desk: desk, link: QuizLink(classId: model.classId, id: model.id, student: student.id)).environment(desk))
    defer { page.close() }
    let extending = try #require(line.buttons.first { $0.level == 4 }).name
    try await until { page.canPress(extending) }
    try page.press(extending)
    try await until { try await desk.door.readMark(cell).levels[Door.RowId(rawValue: line.id)]?.level == 4 }
  }

  // N17, by points: 3 typed is 3 stored.
  @Test func oneWhoNeverSentItIsGivenAScore() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let model = try await QuizModel.sample(desk, "Measuring Growth Points Check")
    let student = try await notSent(model)
    let cell = Door.Cell(classId: model.classId, studentId: student.id, assessmentId: model.id)
    #expect(try await desk.door.readMark(cell).points == nil)
    #expect(student.score != nil, "There is no box to type it in.")
    model.boxes.binding(to: .score(student.id), saved: "").wrappedValue = "3"
    model.boxes.leave(.score(student.id))
    await model.finish()
    #expect(try await desk.door.readMark(cell).points == 3)
  }

  // N18: the Overall Comment is stored for one who sent the quiz and one who did not, trimmed, and an emptied box takes
  // it away. It is the Grader's own: what that saved is here.
  @Test func theOverallCommentIsStoredForAnyone() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let model = try await QuizModel.sample(desk)
    let sent = try #require(model.page?.student)
    let unsent = try await notSent(model)
    for student in [sent, unsent] {
      model.open(student.id)
      await model.finish()
      let cell = Door.Cell(classId: model.classId, studentId: student.id, assessmentId: model.id)
      func type(_ words: String) async {
        let box = QuizBox.comment(student.id)
        model.boxes.binding(to: box, saved: model.page?.student?.comment ?? "").wrappedValue = words
        model.boxes.leave(box)
        await model.finish()
      }
      await type("  Clear steps, \(student.first).  ")
      #expect(try await desk.door.readMark(cell).comment == "Clear steps, \(student.first).")
      await type("")
      #expect(try await desk.door.readMark(cell).comment.isEmpty)
      _ = try await desk.door.setComment(cell, comment: "From the Grader")
      try await model.read()
      #expect(model.page?.student?.comment == "From the Grader")
    }
  }

  // P1, P2: Writes Later gives a day, Missing takes it off again, and the other way about.
  @Test func writesLaterAndMissingTakeEachOtherOff() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let model = try await QuizModel.sample(desk)
    let student = try await notSent(model)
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
  /// One of the sample class's quizzes, or the one by competencies with written answers, once its answers are here.
  static func sample(_ desk: Desk, _ title: String = "Plant Growth Quick Check") async throws -> QuizModel {
    let classId = try #require(desk.classId)
    let quiz = try #require(try await desk.door.readAssessments(classId).first { $0.title == title })
    let model = QuizModel(desk, QuizLink(classId: classId, id: quiz.id))
    model.tryAgain()
    try await until { model.page != nil && model.hasAsked }
    return model
  }
}
