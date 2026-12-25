import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.DashboardLabels

/// The Dashboard on the Mac: the cards at the top (docs/plans/dashboard-parity.md).
@MainActor @Suite(.inTime)
struct DashboardTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  private static let one = Rules.Filters(
    categories: [], competencies: [], modules: [], students: [Door.StudentId(rawValue: "st1")], assessments: [])

  // C2: the class's grade with its word.
  @Test func theCardsSayWhatTheRulesGive() async throws {
    let page = try await PageInWindow.demo(mac, at: .page(.dashboard))
    defer { page.close() }
    let says = try await page.rules()
    let start = "\(Labels.classAverage), \(says.average.value), \(says.average.word)"
    try await page.shows(start)
    #expect(!says.average.word.isEmpty)
  }
}

/// The page before a class is here, and what stands around the cards.
extension DashboardTests {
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
}
