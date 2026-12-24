import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.DashboardLabels

/// The Dashboard on the Mac: the cards at the top (docs/plans/dashboard-parity.md).
@MainActor
struct DashboardTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  private static let unanswered = #"{"message":"Failed to fetch"}"#

  private static let one = Rules.Filters(
    categories: [], competencies: [], modules: [], students: [Door.StudentId(rawValue: "st1")], assessments: [])

  // C2: the class's grade with its word, and it opens the Gradebook. What VoiceOver says is the rules' own.
  @Test func theCardsSayWhatTheRulesGive() async throws {
    let page = try await PageInWindow.demo(mac, at: .page(.dashboard))
    defer { page.close() }
    let says = try await page.rules()
    let work = try #require(says.toGrade)
    let start = "\(Labels.classAverage), \(says.average.value), \(says.average.word)"
    try await page.shows(start)
    let average = try #require(page.spoken.words.first { $0.hasPrefix(start) })
    for words in [average, work.spoken, says.missingLate.spoken, says.nextReport.spoken] {
      try await page.shows(words)
      #expect(page.spoken.canPress(words))
    }
    #expect(!says.average.word.isEmpty && work.spoken.hasSuffix("start grading"))
    #expect(page.has(Labels.glance))
    // All of the class, whatever an earlier press asked of the Gradebook that it never read.
    page.desk.narrowing = (try #require(page.desk.classId), Self.one)
    try page.spoken.press(average)
    #expect(page.desk.place == .page(.gradebook) && page.desk.narrowing == nil)
  }

  // C13: only the students and the assessments that are marked so, each on a chip of its own.
  @Test func missingAndLateOpensTheGradebookOnOnlyThose() async throws {
    let page = try await PageInWindow.demo(mac, at: .page(.dashboard))
    let card = try await page.rules().missingLate
    try await page.shows(card.spoken)
    try page.spoken.press(card.spoken)
    #expect(page.desk.place == .page(.gradebook))
    let asked = try #require(page.desk.narrowing).filters
    #expect(asked.students == card.students && asked.assessments == card.assessments && !card.students.isEmpty)
    // The page's own: it takes what was asked as it opens, and no other may.
    let grid = { page.spoken.window.contentView?.all(GridScroll.self).first }
    try await until { grid()?.model.sheet != nil }
    let model = try #require(grid()).model
    defer { page.close() }
    func shown() -> [Set<String>] {
      let sheet = model.sheet
      return [
        Set(sheet?.rows.map(\.student.id.rawValue) ?? []), Set(sheet?.pieces.map(\.assessment.id.rawValue) ?? []),
      ]
    }
    #expect(shown() == [Set(card.students.map(\.rawValue)), Set(card.assessments.map(\.rawValue))])
    let (students, pieces) = (card.students.count, card.assessments.count)
    try #require(students > 1 && pieces > 1)
    let names = ["Showing \(students) Students", "Showing \(pieces) Assessments"]
    #expect(model.chips.map(\.text) == names)
    // The students' chip taken off leaves the assessments', which still says why some are not there.
    model.remove(try #require(model.chips.first))
    await model.read()
    #expect(model.sheet?.rows.count == 27 && shown()[1] == Set(card.assessments.map(\.rawValue)))
    #expect(model.chips.map(\.text) == [names[1]])
    // With both off, the whole class is back.
    model.remove(try #require(model.chips.first))
    await model.read()
    #expect(model.chips.isEmpty && model.sheet?.rows.count == 27)
    let everything = try await page.desk.door.readAssessments(try #require(page.desk.classId)).count
    #expect(model.sheet?.pieces.count == everything && everything > card.assessments.count)
    // Once: the Gradebook opened another way has everything.
    let again = GradebookModel(page.desk)
    await again.read()
    #expect(again.chips.isEmpty && again.choices?.filters.students.isEmpty == true)
  }

  // C13, at zero: the whole Gradebook. A class with no scores says so.
  @Test func nothingMissingOpensTheWholeGradebook() async throws {
    var one = try OneClassChanged()
    for name in ["score_rows", "tag_rows"] { one.book[name] = [Any]() }
    one.serve(mac)
    let page = PageInWindow(try await mac.signedIn())
    defer { page.close() }
    let says = try await page.rules()
    #expect(says.missingLate.students.isEmpty && says.toGrade == nil)
    try await page.shows("\(Labels.classAverage), \(says.average.value), \(says.average.notes[0].words)")
    page.desk.narrowing = (try #require(page.desk.classId), Self.one)
    try page.spoken.press(says.missingLate.spoken)
    #expect(page.desk.place == .page(.gradebook) && page.desk.narrowing == nil)
    #expect(!page.has(Labels.toGrade))
  }

  // Part of C10: To Grade opens the Grader on the first work waiting, and there is one less to grade when it closes.
  @Test func toGradeOpensTheGraderWhereTheWorkIs() async throws {
    let page = try await PageInWindow.demo(mac, at: .page(.dashboard))
    defer { page.close() }
    let work = try #require(try await page.rules().toGrade)
    let start = try #require(work.start)
    try await page.shows(work.spoken)
    // The second press of a double opens no second one.
    try page.spoken.press(work.spoken)
    try page.spoken.press(work.spoken)
    try await until { page.spoken.window.attachedSheet?.isVisible == true }
    let classId = try #require(page.desk.classId)
    let pieces = try await page.desk.door.readAssessments(classId)
    try await page.shows(try #require(pieces.first { $0.id == start.assessmentId }).title)
    let cell = Door.Cell(classId: classId, studentId: start.studentIds[0], assessmentId: start.assessmentId)
    #expect(try await page.desk.door.setComment(cell, comment: "Seen.").saved)
    try page.spoken.press("Done")
    try await until { page.spoken.window.attachedSheet == nil }
    let left = try #require(try await page.rules().toGrade)
    #expect(try #require(Int(left.value)) == #require(Int(work.value)) - 1)
    try await page.shows(left.spoken)
  }

  // C9 and C10: nothing waiting says so. With nothing to start on, the number shows the Inbox and leads nowhere else.
  @Test func allCaughtUpShowsTheInbox() async throws {
    var one = try OneClassChanged()
    try one.takeWork(mac, isSent: false)
    one.serve(mac)
    let page = PageInWindow(try await mac.signedIn())
    defer { page.close() }
    let words = "0 to grade, all caught up, 0 returned this week: go to the Inbox"
    try await page.shows(words)
    try page.spoken.press(words)
    try await page.shows(Labels.allCaughtUp)
    #expect(page.opened.isEmpty && page.desk.place == .page(.dashboard))
  }

  // The work didn't load: it says so, never that all is caught up, and Try Again reads it.
  @Test func theWorkThatDidNotLoadCanBeTriedAgain() async throws {
    var one = try OneClassChanged()
    try one.takeWork(mac)
    one.serve(mac)
    mac.server.refuse("list_course_submissions_since", 500, Self.unanswered)
    mac.server.hold("list_course_submissions_since")
    let page = PageInWindow(try await mac.signedIn())
    defer { page.close() }
    try await page.shows(Labels.loading)
    #expect(!page.spoken.canPress(Labels.tryAgain))
    mac.server.letGo("list_course_submissions_since")
    try await page.shows(Labels.notLoaded)
    // The Inbox says it too, and may say it before the card has its button.
    try await until { page.spoken.canPress(Labels.tryAgain) }
    #expect(!page.has("caught up"))
    mac.server.allow("list_course_submissions_since")
    mac.server.hold("list_course_submissions_since")
    try page.spoken.press(Labels.tryAgain)
    // The button stays while it reads.
    try await page.shows(Labels.loading)
    #expect(page.has(Labels.tryAgain))
    mac.server.letGo("list_course_submissions_since")
    try await page.shows("1 to grade, ")
    #expect(!page.has(Labels.tryAgain) && !page.has(Labels.notLoaded))
  }

  // Some quiz answers didn't load: the count so far, saying so, until Try Again brings the rest.
  @Test func aQuizThatDidNotLoadLeavesTheCountSoFar() async throws {
    var one = try OneClassChanged()
    try one.takeWork(mac)
    one.serve(mac)
    mac.server.refuse("list_quiz", 500, Self.unanswered)
    let page = PageInWindow(try await mac.signedIn())
    defer { page.close() }
    try await page.shows("1 to grade so far, ")
    #expect(page.has(Labels.someNotLoaded))
    mac.server.allow("list_quiz")
    try page.spoken.press(Labels.tryAgain)
    try await page.shows("1 to grade, ")
    #expect(!page.has(Labels.someNotLoaded) && !page.has(Labels.tryAgain))
  }

  // It comes by itself when the internet is back.
  @Test func theWorkLoadsWhenTheInternetIsBack() async throws {
    var one = try OneClassChanged()
    try one.takeWork(mac)
    one.serve(mac)
    mac.server.refuse("list_course_submissions_since", 500, Self.unanswered)
    let page = PageInWindow(try await mac.signedIn())
    defer { page.close() }
    try await page.shows(Labels.notLoaded)
    mac.goOffline()
    try await page.shows(Shared.offline)
    mac.server.allow("list_course_submissions_since")
    mac.goOffline(false)
    try await page.shows("1 to grade, ")
  }

  // And when only the server was in trouble, with the internet there all along.
  @Test func theWorkLoadsWhenTheServerIsBack() async throws {
    var one = try OneClassChanged()
    try one.takeWork(mac)
    one.serve(mac)
    mac.server.refuse("list_course_submissions_since", 500, Self.unanswered)
    let page = PageInWindow(try await mac.signedIn())
    defer { page.close() }
    try await page.shows(Labels.notLoaded)
    let (engine, looks) = (page.desk.door.engine, try await page.counting("lookForWork"))
    // Allowed first: with the server gone nothing is asked of it, and it may be back before this test says so, by the
    // app's own try or as the window comes to the front.
    mac.server.allow("list_course_submissions_since")
    // As it does by itself once the server has failed often enough. The page looks, and that fails too.
    // Counted from when the page hears of it. One that never heard would look again only a minute later.
    _ = try await engine.call(
      """
      (() => {
        const was = FullVisionDoor.canLook;
        FullVisionDoor.canLook = () => {
          const can = was();
          if (!can && !globalThis.heard) [globalThis.heard, ended.lookForWork] = [true, 0];
          return can;
        };
        _enterDegradedMode(new Error('Server trouble'));
      })()
      """)
    try await until {
      guard try await engine.value(Bool.self, "globalThis.heard === true") == true else { return false }
      return try await looks() >= 1
    }
    // What the page says meanwhile is not asked: the app is in this state only as it opens, before any work has come.
    #expect(!page.desk.isOffline)
    _ = try await engine.call("void retrySupabaseRecovery()")
    try await page.shows("1 to grade, ")
  }
}

/// The page before a class is here, and what stands around the cards.
extension DashboardTests {
  // A class that can't be opened says so, never that it has nothing in it, and Try Again opens it.
  @Test func aClassThatDidNotLoadSaysSo() async throws {
    let page = try await PageInWindow.classNotLoaded(mac)
    defer { page.close() }
    let says = try await page.rules()
    #expect(says.problem == Labels.classFailedTitle)
    try await page.shows(says.problem)
    #expect(!page.has(Labels.classAverage) && !page.has(Labels.noStudents))
    let asked = try await page.counting("trySavingAgain")
    mac.server.allow("get_class_bundle")
    try page.spoken.press(Labels.tryAgain)
    try await page.shows(Labels.classAverage)
    #expect(try await asked() == 1 && !page.has(says.problem))
  }

  // A Grader that comes once the teacher is on another page or class stays shut, and leaves that page's box its own save.
  @Test(arguments: [true, false]) func aGraderTooLateStaysShut(_ isOtherClass: Bool) async throws {
    let desk = try await PageInWindow.demoDesk(mac, setUp: ClassResultsFollowUpTests.twoClasses)
    let model = DashboardModel(desk, try #require(desk.classId))
    try await model.read()
    let start = try #require(model.shown?.toGrade?.start)
    if isOtherClass {
      await desk.openClass(Door.ClassId(rawValue: "sci8b"))
      try #require(desk.classId != model.classId && desk.place == .page(.dashboard))
    } else {
      desk.place = .page(.gradebook)
    }
    // It would open: what keeps it shut is where the teacher is.
    let place = Rules.GraderPlace(
      classId: model.classId, assessmentId: start.assessmentId, studentId: try #require(start.studentIds.first),
      order: start.studentIds, byGroup: false, opened: nil, show: .all)
    #expect(await Grader.open(place, desk) != nil)
    var saves = 0
    desk.finish = { saves += 1 }
    await model.openGrader(start.assessmentId, try #require(start.studentIds.first), order: start.studentIds)
    await desk.finish()
    #expect(model.grading == nil && saves == 1)
  }

  // The class on screen stays until the next is ready (Colin, Dec 24 2026). That it takes no press: ClassOnItsWayTests.
  @Test func aClassStaysUntilTheNextIsReady() async throws {
    var one = try OneClassChanged()
    let other = one.another(2, "Another Class")
    one.serve(mac, others: [other])
    let page = PageInWindow(try await mac.signedIn())
    defer { page.close() }
    let old = try await page.rules()
    try await page.shows(old.average.value)
    for name in ["score_rows", "tag_rows"] { one.book[name] = [Any]() }
    one.serve(mac, others: [other])
    mac.server.hold("get_class_bundle")
    // The app lets go of a page by itself after 3 seconds, and may then show the new class as this Mac last had it.
    _ = try await page.desk.door.engine.call(
      "(() => { const was = setTimeout; setTimeout = (run, ms, ...a) => (ms === 3000 ? 0 : was(run, ms, ...a)); })()")
    let next = try #require(page.desk.classes.map(\.id).first { $0 != page.desk.classId })
    let opening = Task { await page.desk.openClass(next) }
    try await until { page.desk.isLocked }
    // Each look reads the whole window: more of them, on a busy Mac, outlast the wait for the class.
    for _ in 0..<3 {
      #expect(page.desk.classId != next && page.has(old.average.value) && !page.has("No scores yet."))
      try await Task.sleep(for: .milliseconds(20))
    }
    #expect(page.desk.isLocked)
    mac.server.letGo("get_class_bundle")
    await opening.value
    #expect(page.desk.classId == next)
    try await page.shows("No scores yet.")
    #expect(!page.has(old.average.value))
  }

  // A check the server is slow to answer: the page says it is checking, or in the end that it
  // did not load, never that there is nothing in the class.
  @Test func aSlowCheckNeverSaysThereIsNone() async throws {
    var one = try OneClassChanged()
    for name in ["score_rows", "tag_rows"] { one.book[name] = [Any]() }
    one.serve(mac, others: [one.another(2, "Another Class")])
    let desk = try await mac.signedIn()
    let first = try #require(desk.classId)
    let next = try #require(desk.classes.map(\.id).first { $0 != first })
    // Opened once, so this Mac has a copy of each.
    for id in [next, first] {
      await desk.openClass(id)
      try await until { desk.classId == id && !desk.isLocked }
    }
    let page = PageInWindow(desk)
    defer { page.close() }
    try await page.shows("No scores yet.")
    mac.server.hold("get_class_bundle")
    let opening = Task { await desk.openClass(next) }
    try await until { desk.classId == next && !page.has("No scores yet.") }
    try await until { page.has(Labels.checking) || page.has(Labels.classFailed) }
    #expect(!page.has("No scores yet.") && !page.has(Labels.noStudents))
    mac.server.letGo("get_class_bundle")
    await opening.value
    try await page.shows("No scores yet.")
    #expect(!page.has(Labels.checking))
  }

  // A6: the term another page left on does not carry over.
  @Test func everyFigureIsTheYearSoFar() async throws {
    let desk = try await mac.signedIn()
    let classId = try #require(desk.classId)
    try await desk.door.showTerm(classId, term: 1)
    #expect(try await desk.door.readTermShown(classId) == 1)
    let page = PageInWindow(desk)
    defer { page.close() }
    try await page.shows(Labels.classAverage)
    #expect(try await desk.door.readTermShown(classId) == nil)
  }

  // A6: with the year not chosen, a term's figures are not drawn as if they were the year's.
  @Test func noFigureIsDrawnWithoutTheYear() async throws {
    let desk = try await mac.signedIn()
    let classId = try #require(desk.classId)
    try await desk.door.showTerm(classId, term: 1)
    let year = "FullVisionDoor.showYear"
    _ = try await desk.door.engine.call(
      "(() => { globalThis.was = \(year); \(year) = () => { throw new Error('Not chosen'); }; })()")
    let model = DashboardModel(desk, classId)
    await #expect(throws: (any Error).self) { try await model.read() }
    #expect(model.shown == nil)
    _ = try await desk.door.engine.call("(() => { \(year) = globalThis.was; })()")
    try await model.read()
    #expect(model.shown != nil)
    #expect(try await desk.door.readTermShown(classId) == nil)
  }

  // Part of A7: the class menu is there only while the student list is shut.
  @Test(arguments: [true, false]) func theClassMenuStandsInForTheList(_ isListOpen: Bool) async throws {
    let desk = try await mac.signedIn()
    await desk.keepList(open: isListOpen)
    let page = PageInWindow(desk)
    defer { page.close() }
    try await page.shows(Labels.classAverage)
    let (menu, settings) = (page.spoken.places["Class"], page.spoken.places[Labels.classSettings])
    let isBeside = abs(try #require(menu).midY - #require(settings).midY) < 2
    #expect(isBeside == !isListOpen)
    #expect(page.spoken.words.count { $0 == "Class" } == 1)
  }

  // A new class says how to add students, in its own settings.
  @Test func aNewClassSaysHowToAddStudents() async throws {
    var one = try OneClassChanged()
    for name in ["score_rows", "tag_rows", "students"] { one.book[name] = [Any]() }
    one.serve(mac)
    let page = PageInWindow(try await mac.signedIn())
    defer { page.close() }
    try await page.shows(Labels.noStudents)
    let classId = try #require(page.desk.classId)
    try page.spoken.press(Labels.addStudents)
    #expect(page.desk.place == .classSettings(classId, tab: "students"))
  }
}
