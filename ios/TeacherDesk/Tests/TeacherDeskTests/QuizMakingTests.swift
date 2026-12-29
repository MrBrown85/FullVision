import AppKit
import SwiftUI
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.QuizzesLabels

/// What changing a quiz on the Mac's own assessment form does to what is stored (docs/plans/quizzes-parity.md, B and L).
@MainActor @Suite(.inTime)
struct QuizMakingTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  /// The form on an assessment, once its questions are here, or once it is known to have none.
  static func edit(_ id: Door.AssessmentId, _ desk: Desk, hasQuiz: Bool = true) async throws -> NewAssessmentModel {
    desk.making = nil
    desk.editAssessment(id)
    try await until { desk.making != nil }
    let form = try #require(desk.making)
    try await until {
      await form.quiz.read()
      return (form.quiz.shown?.isHere == true) == hasQuiz
    }
    form.settle()
    try await Task.sleep(for: .milliseconds(400))
    return form
  }

  /// Saves, answering Yes to what it asks first. Gives back what it asked. A second press within half a second is no
  /// press, so it waits that long unless it is the first.
  @discardableResult
  static func save(_ form: NewAssessmentModel, _ way: Rules.SaveAs, isFirst: Bool = false) async throws -> [String] {
    var asked: [String] = []
    if !isFirst { try await Task.sleep(for: .milliseconds(600)) }
    form.save(way)
    try await until {
      if let ask = form.talking.asked {
        asked.append(ask.ask.title)
        form.talking.answer(ask, Door.TalkAnswer(button: "yes", on: [], picked: [:]))
      }
      return form.isDone
    }
    let wrong = form.quiz.shown.map { [$0.problem] + $0.rows.map(\.problem) } ?? []
    #expect(form.isDone, "It wasn't saved: \([form.shown.problem, form.shown.stopWords] + wrong)")
    return asked
  }

  /// Fills in the open question as True or False, worth `points`.
  private func write(_ prompt: String, worth points: String, on form: NewAssessmentModel) async throws {
    let maker = form.quiz
    maker.did(.prompt, prompt)
    maker.did(.kind, "true_false")
    maker.did(.isTrue, true)
    maker.did(.points, points)
    try await until { maker.shown?.question?.points == points && maker.shown?.question?.isTrue == "yes" }
  }

  /// A new quiz on Points with one question worth 3.
  private func quizWorth3(_ desk: Desk) async throws -> Door.AssessmentId {
    desk.makeQuiz()
    try await until { desk.making?.shown.hasQuiz == true }
    let form = try #require(desk.making)
    try await until {
      await form.quiz.read()
      return form.quiz.shown?.question != nil
    }
    form.score(by: "points")
    form.did(.category, try #require(form.shown.categories.last).id)
    try await write("What melts?", worth: "3", on: form)
    try await until { form.shown.scoring.points == "3" }
    try await Self.save(form, .create)
    return try #require(desk.newest)
  }

  private func addQuestion(worth points: String, to form: NewAssessmentModel) async throws {
    form.quiz.list(.add, "true_false")
    try await until { form.quiz.shown?.question?.number == 2 }
    try await write("What freezes?", worth: points, on: form)
  }

  private func maxPoints(_ id: Door.AssessmentId, _ desk: Desk) async throws -> Double? {
    let classId = try #require(desk.classId)
    return try await desk.door.readAssessments(classId).first { $0.id == id }?.outOf
  }

  // B7: with no scores a new question raises Max Points. Once a student has a score it stays, so 2 out of 3 is still 2 out
  // of 3, and the teacher can change it.
  @Test func maxPointsStaysOnceAPieceHasScores() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let classId = try #require(desk.classId)
    let id = try await quizWorth3(desk)
    #expect(try await maxPoints(id, desk) == 3)
    var form = try await Self.edit(id, desk)
    try await addQuestion(worth: "1", to: form)
    try await Self.save(form, .save)
    #expect(try await maxPoints(id, desk) == 4)

    let student = try #require(try await desk.door.readStudents(classId, order: .lastName).first).id
    let cell = Door.Cell(classId: classId, studentId: student, assessmentId: id)
    _ = try await desk.door.typePoints(cell, points: 2)
    form = try await Self.edit(id, desk)
    #expect(form.shown.pointsSetBy.isEmpty)
    form.quiz.list(.remove, try #require(form.quiz.shown?.rows.last).key)
    try await until { form.quiz.shown?.rows.count == 1 }
    #expect(try await Self.save(form, .save).isEmpty, "Editing the questions moved a grade.")
    #expect(try await maxPoints(id, desk) == 4, "Editing the questions changed what a scored piece is out of.")
    #expect(try await desk.door.readMark(cell).points == 2)

    form = try await Self.edit(id, desk)
    form.did(.points, "5")
    try await Self.save(form, .save)
    #expect(try await maxPoints(id, desk) == 5)
  }

  // A picture still being made smaller when Save is pressed is saved with the quiz: opened again, the question has it.
  @Test func aPictureOnItsWayIsSavedWithTheQuiz() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    desk.makeQuiz()
    try await until { desk.making?.shown.hasQuiz == true }
    let form = try #require(desk.making)
    try await until {
      await form.quiz.read()
      return form.quiz.shown?.question != nil
    }
    form.score(by: "points")
    form.did(.category, try #require(form.shown.categories.last).id)
    try await write("What is this?", worth: "1", on: form)
    form.quiz.take(try picture())
    form.quiz.did(.pictureWords, "A green leaf")
    form.save(.create)
    try await until { form.isDone }
    let quiz = try await Self.edit(try #require(desk.newest), desk).quiz
    quiz.list(.open, try #require(quiz.shown?.rows.first).key)
    try await until { quiz.shown?.question != nil }
    #expect(quiz.shown?.question?.picture?.description == "A green leaf")
  }

  /// Large enough to take a moment to make smaller.
  private func picture() throws -> Data {
    let (wide, tall) = (4000, 3000)
    let canvas = try #require(
      CGContext(
        data: nil, width: wide, height: tall, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(),
        bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue))
    canvas.setFillColor(CGColor(red: 0.2, green: 0.5, blue: 0.3, alpha: 1))
    canvas.fill(CGRect(x: 0, y: 0, width: wide, height: tall))
    let drawn = NSBitmapImageRep(cgImage: try #require(canvas.makeImage()))
    return try #require(drawn.representation(using: .png, properties: [:]))
  }

  // A9: a saved quiz taken off gives Student Work back at once, and what is asked for there is kept.
  @Test func aQuizTakenOffGivesStudentWorkBack() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let id = try await quizWorth3(desk)
    var form = try await Self.edit(id, desk)
    #expect(form.shown.work == nil)
    form.quiz.takeOff()
    try await until { form.quiz.talking.asked != nil }
    form.quiz.talking.answer(
      try #require(form.quiz.talking.asked), Door.TalkAnswer(button: "yes", on: [], picked: [:]))
    try await until { form.shown.work != nil }
    form.did(.takes, true)
    try await until { form.shown.work?.takes == true }
    try await Self.save(form, .save)
    form = try await Self.edit(id, desk, hasQuiz: false)
    #expect(!form.shown.hasQuiz && form.shown.work?.takes == true)
  }

  // L6: with the server gone, a quiz whose last save was not answered opens with the questions kept here.
  @Test func questionsNotYetSavedOpenWithoutTheServer() async throws {
    let one = try QuizClass(mac)
    let desk = try await mac.signedIn()
    let id = Door.AssessmentId(rawValue: one.work)
    var form = try await Self.edit(id, desk)
    #expect(form.shown.hasQuiz)
    let gone = #"{"message":"Failed to fetch"}"#
    for call in ["save_quiz", "list_quiz"] { mac.server.refuse(call, 500, gone) }
    form.quiz.list(.open, try #require(form.quiz.shown?.rows.first).key)
    try await until { form.quiz.shown?.question != nil }
    form.quiz.did(.prompt, "Which one melts?")
    try await until { form.quiz.shown?.question?.prompt == "Which one melts?" }
    try await Self.save(form, .save)
    _ = try await desk.door.engine.call("Object.keys(_quizHeld ?? {}).forEach(id => delete _quizHeld[id])")
    form = try await Self.edit(id, desk)
    #expect(form.quiz.shown?.rows.first?.words == "Which one melts?")
    #expect(form.quiz.shown?.said.contains("kept on this computer") == true)
  }

  // P3: a day before the first it can be puts the old day back. It never becomes another day and is saved as that.
  @Test func aDayTooEarlyPutsTheOldDayBack() async throws {
    var saved: [String] = []
    let box = DayBox(name: "Day", day: "2027-01-08", first: "2027-01-05") { saved.append($0) }
    let page = SpokenWindow(box.frame(width: 300, height: 60))
    defer { page.close() }
    let picker = try #require(page.window.contentView?.all(NSDatePicker.self).first)
    func type(_ day: String) async throws {
      picker.dateValue = try #require(Day.date(day))
      picker.sendAction(picker.action, to: picker.target)
      try await Task.sleep(for: .milliseconds(1800))
    }
    try await type("2027-01-02")
    #expect(saved.isEmpty)
    try await type("2027-01-06")
    #expect(saved == ["2027-01-06"])
  }

  // A press on a date with no day only opens its calendar. It is saved once a day in it is pressed, and that is the day.
  @Test func anEmptyDateSavesNothingUntilADayIsChosen() async throws {
    var saved: [String] = []
    let box = DayBox(name: "Due", day: "", first: "2027-01-05", addsOn: "2027-01-08") { saved.append($0) }
    let page = SpokenWindow(box.frame(width: 300, height: 60))
    defer { page.close() }
    let calendar = { page.window.childWindows?.first { "\(type(of: $0))".contains("Popover") } }
    nonisolated(unsafe) var popover: NSPopover?
    let opens = NotificationCenter.default.addObserver(
      forName: NSPopover.willShowNotification, object: nil, queue: nil
    ) { note in
      nonisolated(unsafe) let opened = note.object as? NSPopover
      // Whoever is using this Mac would shut it with a click anywhere.
      MainActor.assumeIsolated { opened?.behavior = .applicationDefined }
      popover = opened
    }
    defer { NotificationCenter.default.removeObserver(opens) }
    try page.press("Due: \(Rules.ObservationsLabels.none)")
    try await until { calendar() != nil }
    #expect(saved.isEmpty)
    popover?.close()
    try await until { calendar() == nil }
    #expect(saved.isEmpty)
    try page.press("Due: \(Rules.ObservationsLabels.none)")
    try await until { calendar() != nil }
    let day = try #require(Day.date("2027-01-20")).formatted(date: .long, time: .omitted)
    try SpokenWindow(reading: try #require(calendar())).press(day)
    try await until { !saved.isEmpty }
    #expect(saved == ["2027-01-20"])
  }
}
