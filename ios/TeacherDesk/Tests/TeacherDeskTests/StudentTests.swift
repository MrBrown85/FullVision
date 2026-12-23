import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.StudentLabels

/// The Student page on the Mac, its first step: the header and the tabs (docs/plans/student-parity.md).
@MainActor
struct StudentTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  /// Two titles Missing, one Excused and one Late for the first student.
  private static let owing = """
    ['NS', 'NS', 'EXC', 'LATE'].forEach((status, at) =>
      setAssignmentStatus('sci8', 'st1', getAssessments('sci8')[at].id, status))
    """

  // C1 C3 C7 D1 D4-D7: every word on it is the rules' own, in each grading style.
  @Test(arguments: ["proficiency", "letter", "both"]) func itSaysWhatTheRulesGive(_ style: String) async throws {
    let page = try await StudentInWindow.open(mac, setUp: "updateCourse('sci8', { gradingSystem: '\(style)' })")
    defer { page.close() }
    let (student, figures) = try await { ($0.student, $0.figures) }(page.settled())
    for words in [student.name, student.pronouns, student.number, figures.birthday] where !words.isEmpty {
      #expect(page.has(words))
    }
    #expect((figures.level == nil) == (style == "letter") && (figures.letter == nil) == (style == "proficiency"))
    if let level = figures.level { #expect(page.has("\(level.text), \(level.word)")) }
    if let letter = figures.letter { #expect(page.has("\(letter.text), \(letter.percent)")) }
    for (name, titles) in [
      (Shared.missing, figures.missing), (Shared.excused, figures.excused), (Shared.late, figures.late),
    ] {
      #expect(page.spoken.canPress("\(titles.count) \(name)") == !titles.isEmpty)
    }
  }

  // C2: each designation's own tag, then IEP and Modified.
  @Test func designationsAreTagsBesideTheName() async throws {
    let page = try await StudentInWindow.open(mac)
    defer { page.close() }
    let student = try await page.settled().student
    try #require(!student.designations.isEmpty)
    for each in student.designations { #expect(page.has("\(each.code) \(each.name)")) }
    #expect(page.has(Labels.iep) == student.designations.contains(where: \.needsIep))
  }

  // B2 D2: Next goes through the class and keeps the tab. At each end VoiceOver hears that the button is off.
  @Test func nextGoesToTheEndOfTheClass() async throws {
    let page = try await StudentInWindow.open(mac, at: 25)
    defer { page.close() }
    let all = try await page.desk.door.readStudents(StudentInWindow.demo, order: .lastName)
    try page.press(tab: "Grades")
    try await until { page.openTab?.hasPrefix("Grades") == true }
    try await until { page.spoken.canPress("\(Labels.next): \(all[26].name)") }
    #expect(page.spoken.canPress("\(Labels.previous): \(all[24].name)"))
    try page.spoken.press("\(Labels.next): \(all[26].name)")
    #expect(page.desk.place == .student(all[26].id))
    #expect(try await page.settled().student == all[26])
    #expect(page.openTab?.hasPrefix("Grades") == true)
    #expect(page.spoken.words.contains(Labels.next) && !page.spoken.canPress(Labels.next))
    page.desk.place = .student(all[0].id)
    try await page.settled()
    #expect(page.spoken.words.contains(Labels.previous) && !page.spoken.canPress(Labels.previous))
    #expect(page.openTab?.hasPrefix("Grades") == true)
  }

  // The part of A2 a Mac has: the tab last opened is the one that opens next time.
  @Test func theLastTabOpensNextTime() async throws {
    let page = try await StudentInWindow.open(mac)
    try page.press(tab: "Observations")
    try await until { page.openTab?.hasPrefix("Observations") == true }
    #expect(page.has(Labels.notBuilt))
    page.close()
    let again = try await StudentInWindow.open(mac, at: 3)
    defer { again.close() }
    #expect(again.openTab?.hasPrefix("Observations") == true)
    // Its part opens in today's FullVision, on this tab and student.
    try again.spoken.press(Labels.openToday)
    let id = try await again.settled().student.id.rawValue
    #expect(again.opened == ["https://fullvision.ca/student?id=\(id)&course=sci8&tab=evidence"])
  }

  // D2: the arrows go round, and Home and End go to the ends. VoiceOver hears tabs, one of them open.
  @Test func theKeysMoveBetweenTabs() async throws {
    let page = try await StudentInWindow.open(mac)
    defer { page.close() }
    #expect(page.tabs.count == 6 && page.tabs.count(where: \.isOpen) == 1)
    #expect(Set(page.tabs.map(\.role)) == ["AXRadioButton"])
    // Tab, as the teacher presses it, until the tabs have the keyboard.
    for _ in 0..<12 {
      try page.spoken.key("\t", 48)
      try await Task.sleep(for: .milliseconds(50))
      try page.spoken.key("\u{F72B}", 119)
      try await Task.sleep(for: .milliseconds(100))
      if page.openTab?.hasPrefix("Learner Profile") == true { break }
    }
    #expect(page.openTab?.hasPrefix("Learner Profile") == true)
    for (key, code, name) in [
      ("\u{F703}", UInt16(124), "Overview"), ("\u{F702}", 123, "Learner Profile"), ("\u{F702}", 123, "Observations"),
      ("\u{F729}", 115, "Overview"),
    ] {
      try page.spoken.key(key, code)
      try await until { page.openTab?.hasPrefix(name) == true }
    }
  }

  // D8 D9: Work goes when the class takes none and none is in. If it was open, Overview opens.
  @Test func overviewOpensWhenWorkGoes() async throws {
    let page = try await StudentInWindow.open(mac)
    defer { page.close() }
    try page.press(tab: "Work")
    try await until { page.openTab?.hasPrefix("Work") == true }
    try await page.run(
      """
      saveDemoStudentWork('sci8', { course: { send_work: false }, assessments: [], submissions: [] }),
      setActiveTerm('sci8', null)
      """)
    try await until { page.openTab?.hasPrefix("Overview") == true }
    #expect(page.tabs.count == 5 && !page.tabs.contains { $0.words.hasPrefix("Work") })
  }

  // C6: a press opens the titles, and Escape puts them away.
  @Test func aCountOpensItsTitles() async throws {
    let page = try await StudentInWindow.open(mac, setUp: Self.owing)
    defer { page.close() }
    let missing = try await page.settled().figures.missing
    try #require(missing.count >= 2)
    #expect(page.titles == nil)
    try page.spoken.press("\(missing.count) \(Shared.missing)")
    try await until { page.titles != nil }
    let window = try #require(page.titles)
    let words = page.spoken.parts(of: window).compactMap { SpokenWindow.asked($0, "accessibilityValue") as? String }
    #expect(words.filter(missing.contains) == missing)
    let escape = try #require(
      NSEvent.keyEvent(
        with: .keyDown, location: .zero, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime,
        windowNumber: window.windowNumber, context: nil, characters: "\u{1B}", charactersIgnoringModifiers: "\u{1B}",
        isARepeat: false, keyCode: 53))
    window.sendEvent(escape)
    try await until { page.titles == nil }
  }

  // The next student's page is empty until their own answer is here.
  @Test func nothingOfTheLastStudentStays() async throws {
    let desk = try mac.desk()
    await desk.open()
    await desk.startDemo()
    let all = try await desk.door.readStudents(StudentInWindow.demo, order: .lastName)
    let model = StudentModel(desk, StudentInWindow.demo)
    desk.place = .student(all[0].id)
    await model.read(.init(student: all[0].id, tab: "", version: 0))
    #expect(model.shown?.student.id == all[0].id)
    desk.place = .student(all[1].id)
    #expect(model.shown == nil && model.page(of: all[1].id) == nil)
    // An answer for a student the teacher has left is dropped.
    await model.read(.init(student: all[0].id, tab: "", version: 0))
    #expect(model.shown == nil)
    await model.read(.init(student: all[1].id, tab: "", version: 0))
    #expect(model.shown?.student.id == all[1].id)
  }

  // A student made a moment ago stays, on the same tab, when the server names them; the student list keeps its pick.
  @Test func aNewStudentsPageFollowsTheirId() async throws {
    let page = try await StudentInWindow.open(
      mac, setUp: "saveStudents('sci8', [...getStudents('sci8'), { ...getStudents('sci8')[0], id: 'stnew1' }])")
    defer { page.close() }
    let new = Door.StudentId(rawValue: "stnew1")
    page.desk.place = .student(new)
    try await page.settled()
    try page.press(tab: "Work")
    try await until { page.openTab?.hasPrefix("Work") == true }
    let server = "f1000000-0000-4000-8000-000000000001"
    try await page.run("_rekey('sci8', 'student', 'stnew1', '\(server)', null), setActiveTerm('sci8', null)")
    var isBlank = false
    try await until {
      isBlank = isBlank || page.tabs.isEmpty
      return page.desk.place == .student(Door.StudentId(rawValue: server))
    }
    for _ in 0..<20 {
      isBlank = isBlank || page.tabs.isEmpty
      try await Task.sleep(for: .milliseconds(10))
    }
    #expect(!isBlank && page.openTab?.hasPrefix("Work") == true)
  }

  // A8: a term chosen in Reports doesn't carry over: the figures are the year's.
  @Test func everyFigureIsTheYearSoFar() async throws {
    let desk = try mac.desk()
    await desk.open()
    await desk.startDemo()
    let id = try #require(try await desk.door.readStudents(StudentInWindow.demo, order: .lastName).first).id
    desk.place = .student(id)
    func says() async throws -> Rules.StudentFigures? {
      let link = Rules.StudentPageLink(tab: "", observation: "", hadWork: false)
      return try await desk.door.rules.readStudentPage(StudentInWindow.demo, studentId: id, link: link).shown?.figures
    }
    let year = try await says()
    try await desk.door.showTerm(StudentInWindow.demo, term: 1)
    try #require(try await says() != year)
    let model = StudentModel(desk, StudentInWindow.demo)
    await model.read(.init(student: id, tab: "", version: 0))
    #expect(model.shown?.figures == year && year != nil)
  }

  // A5: a student who isn't in the class, and the way back.
  @Test func aStudentWhoIsNotThereSaysSo() async throws {
    let page = try await StudentInWindow.open(mac)
    defer { page.close() }
    page.desk.place = .student(Door.StudentId(rawValue: "nobody"))
    try await page.shows(Labels.notFound)
    #expect(page.has(Labels.notFoundWhy) && page.tabs.isEmpty)
    try page.spoken.press(Labels.toDashboard)
    #expect(page.desk.place == .page(.dashboard))
  }

  // Another class is open: this one opens, once. An archived one says so and opens today's.
  @Test(arguments: [false, true]) func theClassOpensUnlessItIsArchived(_ isArchived: Bool) async throws {
    let desk = try mac.desk()
    await desk.open()
    await desk.startDemo()
    _ = try await desk.door.engine.call(
      """
      saveCourses({ ...COURSES, sci8b: { ...COURSES.sci8, id: 'sci8b', name: 'Block B', archived: \(isArchived) } }),
      saveStudents('sci8b', getStudents('sci8')), saveAssessments('sci8b', getAssessments('sci8'))
      """)
    let id = try #require(try await desk.door.readStudents(StudentInWindow.demo, order: .lastName).first).id
    desk.place = .student(id)
    let other = Door.ClassId(rawValue: "sci8b")
    let page = StudentInWindow(desk, page: StudentPage(desk: desk, classId: other, studentId: id))
    defer { page.close() }
    try await page.shows(isArchived ? Labels.archived : Labels.writeComments)
    #expect(try await desk.door.openClassId() == (isArchived ? StudentInWindow.demo : other))
    if isArchived {
      try page.spoken.press(Labels.openToday)
      #expect(page.opened == ["https://fullvision.ca/student?id=\(id.rawValue)&course=sci8b"])
    }
  }

  // B1 B3 C10: the way back, and what opens in today's FullVision. View as Student only while the class has the page.
  @Test(arguments: [true, false]) func theLinksOpenTheRightPages(_ hasPage: Bool) async throws {
    let page = try await StudentInWindow.open(
      mac, setUp: "saveReturnSettings('sci8', { student_page_enabled: \(hasPage) })")
    defer { page.close() }
    let id = try await page.settled().student.id.rawValue
    #expect(page.spoken.canPress(Labels.viewAsStudent) == hasPage)
    try page.spoken.press(Labels.editStudent)
    try page.spoken.press(Labels.writeComments)
    #expect(
      page.opened == [
        "https://fullvision.ca/student?id=\(id)&course=sci8",
        "https://fullvision.ca/reports?course=sci8&tab=questionnaire&student=\(id)",
      ])
    try page.spoken.press(Page.dashboard.name)
    #expect(page.desk.place == .page(.dashboard))
  }

  // Counts and titles only: no note's words are anywhere on the page, on any tab.
  @Test func noNoteIsShown() async throws {
    let page = try await StudentInWindow.open(
      mac, setUp: "addQuickOb('sci8', 'st1', 'Private words here', [], 'concern', null)")
    defer { page.close() }
    let tabs = try await page.settled().tabs
    let notes = try #require(
      try await page.desk.door.engine.value(
        [String].self, "getStudentQuickObs('sci8', 'st1').map(note => note.text)"))
    #expect(notes.contains("Private words here"))
    for tab in tabs {
      try page.press(tab: tab.name)
      try await until { page.openTab?.hasPrefix(tab.name) == true }
      #expect(!notes.contains(where: page.has))
    }
  }
}
