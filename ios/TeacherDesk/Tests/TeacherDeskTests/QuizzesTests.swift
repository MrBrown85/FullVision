import Foundation
import ImageIO
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.QuizzesLabels

/// What grading a quiz and making one save on the Mac (docs/plans/quizzes-parity.md).
@MainActor
struct QuizzesTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  /// The sample class's quiz by competencies, with written answers.
  private func open(_ desk: Desk) async throws -> QuizModel {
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

  /// Presses `button` on what the page asks.
  private func answer(_ model: QuizModel, _ button: String) async throws {
    try await until { model.talking.asked != nil }
    let asked = try #require(model.talking.asked)
    model.talking.answer(asked, Door.TalkAnswer(button: button, on: [], picked: [:]))
    try await until { model.talking.asked == nil }
  }

  // Confirm saves the suggested grades only once it is answered Yes, and its Undo takes them all back.
  @Test func confirmSavesOnlyOnYesAndUndoTakesItBack() async throws {
    let model = try await open(try await PageInWindow.demoDesk(mac))
    let before = try #require(model.page)
    try #require(!before.bar.confirm.isEmpty, "The sample quiz has nothing to confirm.")
    model.confirm()
    try await answer(model, "cancel")
    await model.finish()
    #expect(model.page == before)
    model.confirm()
    try await answer(model, "yes")
    await model.finish()
    #expect(model.page?.bar.did.isEmpty == false)
    #expect(model.page?.bar.confirm != before.bar.confirm)
    model.undoConfirm()
    await model.finish()
    #expect(model.page?.bar.confirm == before.bar.confirm)
    #expect(model.page?.picks == before.picks)
  }

  // Return 3 Graded: what Confirm saved goes back to students only once it is answered Yes, and then the button goes.
  @Test func returnSendsTheDraftsBackOnlyOnYes() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let model = try await open(desk)
    model.confirm()
    try await answer(model, "yes")
    await model.finish()
    let words = try #require(model.page?.bar.giveBack)
    try #require(words.hasPrefix("Return "), "Confirm left no draft to return.")
    func drafts() async throws -> Int {
      let ids = try await desk.door.readStudents(model.classId, order: .lastName).map(\.id)
      return try await desk.door.readToReturn(model.classId, assessmentId: model.id, studentIds: ids)?.students.count
        ?? 0
    }
    let waiting = try await drafts()
    #expect(waiting > 0 && words == "Return \(waiting) Graded")

    let page = SpokenWindow(
      QuizPage(desk: desk, link: QuizLink(classId: model.classId, id: model.id)).environment(desk))
    defer { page.close() }
    try await until { page.canPress(words) }
    try page.press(words)
    try await until { page.canPress("Cancel") }
    try page.press("Cancel")
    try await until { !page.canPress("Cancel") }
    #expect(try await drafts() == waiting)
    model.giveBack()
    try await answer(model, "yes")
    await model.finish()
    #expect(try await drafts() == 0)
    try await until { !page.canPress(words) }
  }

  // Points typed for an answer are saved, held to what the question is worth and to the nearest half. Words change
  // nothing, and an emptied box takes them away (O4).
  @Test func typedPointsAreHeldToWhatTheQuestionIsWorth() async throws {
    let model = try await open(try await PageInWindow.demoDesk(mac))
    let picks = try #require(model.page?.picks)
    var found: Rules.QuizAnswerShown?
    for pick in picks where found == nil {
      model.open(Door.StudentId(rawValue: pick.id))
      await model.finish()
      found = model.page?.student?.answers.first { $0.points != nil }
    }
    let answer = try #require(found)
    func now() -> Rules.QuizPointsBox? { model.page?.student?.answers.first { $0.id == answer.id }?.points }
    func type(_ words: String) async throws {
      let points = try #require(now())
      let shown = try #require(model.page?.student?.answers.first { $0.id == answer.id })
      let box = model.box(for: shown, points)
      model.boxes.binding(to: box, saved: points.text).wrappedValue = words
      model.boxes.leave(box)
      await model.finish()
    }
    let worth = try #require(now()).worth
    try await type("\(worth + 50)")
    #expect(now().flatMap { Double($0.text) } == worth)
    try await type("0,7")
    #expect(now()?.text == "0.5")
    try await type("lots")
    #expect(now()?.text == "0.5")
    try await type("")
    #expect(now()?.text.isEmpty == true)
  }

  // M7: from Assignments' To Grade it lists only those, who stay as they are graded, until Show All.
  @Test func aQuizOpenedFromToGradeListsOnlyThoseStudents() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let everyone = try await open(desk)
    let id = try #require(everyone.page).picks.count
    let model = QuizModel(desk, QuizLink(classId: everyone.classId, id: everyone.id, show: .toGrade))
    model.tryAgain()
    try await until { model.page != nil && model.hasAsked }
    let listed = try #require(model.page).picks.map(\.id)
    #expect(!listed.isEmpty && listed.count < id)
    #expect(model.page?.only == "To Grade")
    model.confirm()
    try await answer(model, "yes")
    await model.finish()
    #expect(model.page?.picks.map(\.id) == listed)
    model.open(.competency)
    await model.finish()
    #expect(Set(model.page?.table?.rows.map(\.student.rawValue) ?? []) == Set(listed))
    model.showAll()
    model.open(.student)
    await model.finish()
    #expect(model.page?.picks.count == id && model.page?.only.isEmpty == true)
  }

  // Class Results' H1 and H4: each question is counted, and pressing one opens the quiz at it.
  @Test func classResultsCountsEachQuestionAndOpensIt() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let quiz = try await open(desk)
    let results = ClassResults(desk)
    await results.open(Rules.Work(classId: quiz.classId, assessmentId: quiz.id, shown: []))
    try await until { results.questions != nil }
    let line = try #require(results.questions?.lines.first)
    #expect(line.counts.map(\.count) == [16, 0, 2] && line.share == "89%")
    #expect(line.mostWrong.contains("A pie chart"))
    results.open(question: line.id)
    let link = QuizLink(classId: quiz.classId, id: quiz.id, view: .question, question: line.id.rawValue)
    try await until { desk.place == .quiz(link) }
  }

  // New Quiz: what is typed is saved with its assessment, whose points are its questions' own, and opens again as it was.
  @Test func aQuizMadeOnTheFormIsSavedWithItsAssessment() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    desk.makeQuiz()
    try await until { desk.making?.shown.hasQuiz == true }
    let form = try #require(desk.making)
    let maker = form.quiz
    try await until {
      await maker.read()
      return maker.shown?.question != nil
    }
    form.save(.create)
    try await until {
      await maker.read()
      return maker.shown?.question?.problems.isEmpty == false
    }
    #expect(!form.isDone, "A quiz with nothing written was saved.")

    maker.did(.prompt, "What melts?")
    maker.did(.kind, "true_false")
    maker.did(.isTrue, true)
    maker.did(.points, "3")
    form.score(by: "points")
    form.did(.category, try #require(form.shown.categories.last).id)
    try await until {
      await maker.read()
      return maker.shown?.question?.points == "3" && form.shown.scoring.points == "3"
    }
    #expect(form.shown.pointsSetBy.isEmpty == false)
    try await Task.sleep(for: .milliseconds(600))
    form.save(.create)
    try await until { form.isDone }
    let id = try #require(desk.newest)
    desk.making = nil

    desk.editAssessment(id)
    try await until { desk.making != nil }
    let opened = try #require(desk.making)
    let again = opened.quiz
    try await until {
      await again.read()
      return again.shown?.isHere == true
    }
    again.list(.open, try #require(again.shown?.rows.first).key)
    try await until { again.shown?.question != nil }
    let question = try #require(again.shown?.question)
    #expect(question.prompt == "What melts?")
    #expect(question.kind == .trueFalse && question.isTrue == "yes" && question.points == "3")
  }

  // A photo is made smaller to the web's own limits, and says nothing of where it was taken.
  @Test func aPictureIsMadeSmallerAndKeepsNoPlace() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let limits = try await desk.door.rules.quizPictureLimits()
    let photo = try #require(Photo.taken(wide: 3000, high: 2000))
    #expect(Photo.place(photo) != nil)
    let made = try QuizPictureFile.made(photo, limits).get()
    #expect(Photo.size(made) == CGSize(width: 1600, height: 1067))
    #expect(Photo.place(made) == nil)
    #expect(Double(made.count) <= limits.bytes)
    let small = try #require(Photo.taken(wide: 300, high: 200))
    #expect(Photo.size(try QuizPictureFile.made(small, limits).get()) == CGSize(width: 300, height: 200))
    #expect(throws: QuizPictureFile.Refused.type) { try QuizPictureFile.made(Data("words".utf8), limits).get() }
  }
}

/// A photo with the place it was taken in it.
private enum Photo {
  static func taken(wide: Int, high: Int) -> Data? {
    let made = NSMutableData()
    guard
      let canvas = CGContext(
        data: nil, width: wide, height: high, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(),
        bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue), let image = canvas.makeImage(),
      let file = CGImageDestinationCreateWithData(made, "public.jpeg" as CFString, 1, nil)
    else { return nil }
    let place: [CFString: Any] = [kCGImagePropertyGPSLatitude: 49.1, kCGImagePropertyGPSLatitudeRef: "N"]
    CGImageDestinationAddImage(file, image, [kCGImagePropertyGPSDictionary: place] as CFDictionary)
    return CGImageDestinationFinalize(file) ? made as Data : nil
  }

  private static func about(_ data: Data) -> [CFString: Any]? {
    CGImageSourceCreateWithData(data as CFData, nil).flatMap {
      CGImageSourceCopyPropertiesAtIndex($0, 0, nil) as? [CFString: Any]
    }
  }
  static func place(_ data: Data) -> Any? { about(data)?[kCGImagePropertyGPSDictionary] }
  static func size(_ data: Data) -> CGSize? {
    guard let wide = about(data)?[kCGImagePropertyPixelWidth] as? Int,
      let high = about(data)?[kCGImagePropertyPixelHeight] as? Int
    else { return nil }
    return CGSize(width: wide, height: high)
  }
}
