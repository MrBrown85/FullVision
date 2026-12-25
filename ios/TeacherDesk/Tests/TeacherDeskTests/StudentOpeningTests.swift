import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.StudentLabels

/// The Student page while its class opens, and when it can't.
@MainActor
struct StudentOpeningTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  // Another class is open: this one opens, archived or not. Its marks are the student's in that class, and a level set by
  // hand is saved there and nowhere else. The Dashboard then has the class before it.
  @Test(arguments: [false, true]) func theClassOpensArchivedOrNot(_ isArchived: Bool) async throws {
    let (desk, id) = try await beforeAnotherClass(isArchived)
    let page = PageInWindow(desk, showing: StudentPage(desk: desk, classId: other, studentId: id))
    defer { page.close() }
    try await page.shows(Labels.writeComments)
    #expect(try await desk.door.openClassId() == other)
    // Every mark is a 1 in that class, and what the page says is worked out from them.
    let (here, before) = (try await grade(desk, other, id), try await grade(desk, PageInWindow.studentClass, id))
    #expect(here != before && page.spoken.words.contains { $0.contains(here) })

    let model = StudentModel(desk, other)
    try await model.read(.init(student: id, tab: "", version: 0))
    func rows(_ classId: Door.ClassId) async throws -> [Rules.CompetencyRow] {
      try await desk.door.rules.readCompetenciesOpen(
        classId, studentId: id, sort: .map, open: [], uncovered: [], isWhole: true
      ).tab.groups.flatMap(\.rows)
    }
    let was = try await rows(PageInWindow.studentClass)
    let one = try #require(try await rows(other).first(where: \.canOpen))
    let open = try await desk.door.rules.readCompetenciesOpen(
      other, studentId: id, sort: .map, open: [one.id], uncovered: [], isWhole: true)
    model.openSetting(try #require(open.inside.first))
    model.visit.setting?.level = 4
    model.visit.setting?.reason = "Showed it in class"
    await model.saveLevel()
    let set = try #require(try await rows(other).first { $0.id == one.id })
    #expect(set.isOverridden && set.badge.level == 4)
    #expect(try await rows(PageInWindow.studentClass) == was)

    guard isArchived else { return }
    let dashboard = PageInWindow(desk, at: .page(.dashboard))
    defer { dashboard.close() }
    try await until { try await desk.door.openClassId() == PageInWindow.studentClass }
  }

  private func grade(_ desk: Desk, _ classId: Door.ClassId, _ id: Door.StudentId) async throws -> String {
    try await desk.door.readOverall(classId, studentId: id).grades.map(\.text).joined(separator: " ")
  }

  // One that can't be opened, or read, says so and can be tried again.
  @Test func aClassThatCannotBeOpenedOrReadCanBeTriedAgain() async throws {
    let (desk, id) = try await beforeOneNotLoaded()
    let engine = desk.door.engine
    // In the order it has: the class is the open one, and the page has been told so, before its load fails.
    _ = try await engine.call(
      """
      void (window.opens = switchActiveCourse, switchActiveCourse = async id => {
        setActiveCourse(id); setPageLock('switching', true); setPageLock('switching', false);
        throw new Error('No room.');
      })
      """)
    let page = PageInWindow(desk, showing: StudentPage(desk: desk, classId: next, studentId: id))
    defer { page.close() }
    try await page.shows(Shared.classFailed)
    #expect(page.has(Shared.classFailedWhy) && !page.has(Labels.notFound))
    _ = try await engine.call("void (switchActiveCourse = opens)")
    try page.spoken.press(Shared.tryAgain)
    try await page.shows(Labels.writeComments)
    #expect(!page.has(Shared.classFailed))
    _ = try await engine.call(
      """
      void (window.reads = FullVisionRules.readStudentPage,
        FullVisionRules.readStudentPage = () => { throw new Error('No room.'); })
      """)
    try await desk.door.showTerm(next, term: nil)
    try await page.shows(Shared.classFailed)
    _ = try await engine.call("void (FullVisionRules.readStudentPage = reads)")
    try page.spoken.press(Shared.tryAgain)
    try await page.shows(Labels.writeComments)
  }

  // Another class picked before this one arrived is on its way to its own page: no failure, and this one isn't asked for
  // again.
  @Test func anOpeningThatLosesToAnotherPickGivesWay() async throws {
    let (desk, id) = try await beforeAnotherClass()
    _ = try await desk.door.engine.call(
      "void (window.asks = 0, switchActiveCourse = () => { asks += 1; return Promise.resolve(false); })")
    let model = StudentModel(desk, other)
    for version in 0..<2 { try await model.read(.init(student: id, tab: "", version: version)) }
    #expect(model.page(of: id)?.state == .closed)
    #expect(try await desk.door.engine.value(Int.self, "asks") == 1)
  }

  // The server refuses the class: that is what the page says, not that the student isn't in it.
  @Test func aClassThatDidNotLoadCanBeTriedAgain() async throws {
    let one = try OneClassChanged()
    one.serve(mac)
    mac.server.refuse("get_class_bundle", 500, #"{"message":"Failed to fetch"}"#)
    let page = PageInWindow(try await mac.signedIn(), at: .student(try first(of: one)))
    defer { page.close() }
    try await page.shows(Shared.classFailed)
    #expect(!page.has(Labels.notFound))
    mac.server.allow("get_class_bundle")
    try page.spoken.press(Shared.tryAgain)
    try await page.shows(Labels.writeComments)
    #expect(!page.has(Shared.classFailed) && page.studentTabs.count >= 5)
  }

  // What this Mac kept shows while the server is slow, or once it says no, with why over it: the counts aren't known.
  @Test(arguments: [true, false]) func aKeptClassSaysItMayNotBeAllThereIs(_ isSlow: Bool) async throws {
    let one = try OneClassChanged()
    one.serve(mac)
    let id = try first(of: one)
    let before = PageInWindow(try await mac.signedIn(), at: .student(id))
    try await before.studentShown()
    #expect(![Labels.checking, Shared.classFailed].contains(where: before.has))
    before.close()
    let kept = try #require(before.desk.classId).rawValue
    try await until { mac.kept.contains { $0.contains("students") && $0.contains(kept) } }
    if isSlow {
      mac.server.hold("get_class_bundle")
    } else {
      mac.server.refuse("get_class_bundle", 500, #"{"message":"Failed to fetch"}"#)
    }
    let desk = try mac.desk()
    // Not waited for here: with nothing kept it would wait for the held answer for good.
    let opening = Task { await desk.open() }
    defer { mac.server.letGo("get_class_bundle") }
    try await until { desk.phase == .open }
    let page = PageInWindow(desk, at: .student(id))
    defer { page.close() }
    let why = isSlow ? Labels.checking : Shared.classFailed
    try await page.shows(why)
    try await page.studentShown()
    #expect(page.has(why) && !page.has("0 \(Shared.missing)"))
    if isSlow {
      mac.server.letGo("get_class_bundle")
    } else {
      #expect(page.has(Shared.classFailedWhy))
      mac.server.allow("get_class_bundle")
      try page.spoken.press(Shared.tryAgain)
    }
    try await until { !page.has(why) }
    try await until { page.studentTabs.first?.words.contains(Shared.missing) == true }
    await opening.value
  }

  @Test func aClassOnItsWaySaysNothingOfItYet() async throws {
    let (desk, id) = try await beforeOneNotLoaded()
    let loads = mac.server.count("get_class_bundle")
    mac.server.hold("get_class_bundle")
    let page = PageInWindow(desk, showing: StudentPage(desk: desk, classId: next, studentId: id))
    defer { page.close() }
    try await until { mac.server.count("get_class_bundle") > loads }
    for _ in 0..<10 {
      #expect(![Labels.notFound, Shared.classFailed, Labels.writeComments].contains(where: page.has))
      try await Task.sleep(for: .milliseconds(20))
    }
    mac.server.letGo("get_class_bundle")
    try await page.shows(Labels.writeComments)
  }

  private let other = Door.ClassId(rawValue: "sci8b")

  /// Demo Mode's class is open, and `other` has the same students. The first of them is picked.
  private func beforeAnotherClass(_ isArchived: Bool = false) async throws -> (Desk, Door.StudentId) {
    let desk = try await PageInWindow.demoDesk(
      mac,
      setUp: """
        saveCourses({ ...COURSES, sci8b: { ...COURSES.sci8, id: 'sci8b', name: 'Block B', archived: \(isArchived) } }),
        saveStudents('sci8b', getStudents('sci8')), saveAssessments('sci8b', getAssessments('sci8')),
        saveLearningMap('sci8b', getLearningMap('sci8')),
        saveScores('sci8b', Object.fromEntries(Object.entries(getScores('sci8')).map(([id, all]) =>
          [id, all.map(one => ({ ...one, score: 1, mod: 0 }))])))
        """)
    let id = try await PageInWindow.students(desk)[0].id
    desk.place = .student(id)
    return (desk, id)
  }

  private let next = Door.ClassId(rawValue: "e0000000-0000-4000-8000-000000000002")

  /// Signed in, with `next` a second class this Mac hasn't loaded yet.
  private func beforeOneNotLoaded() async throws -> (Desk, Door.StudentId) {
    let one = try OneClassChanged()
    one.serve(mac, others: [one.another(2, "Science 9")])
    let (desk, id) = (try await mac.signedIn(), try first(of: one))
    desk.place = .student(id)
    return (desk, id)
  }

  private func first(of one: OneClassChanged) throws -> Door.StudentId {
    Door.StudentId(rawValue: try #require(one.list("students").first?["enrollment_id"] as? String))
  }
}
