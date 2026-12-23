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

  // C1-C3 C7 D1 D4-D7: every word is the rules' own, in each grading style. No note's words are on it, on any tab.
  @Test(arguments: ["proficiency", "letter", "both"]) func itSaysWhatTheRulesGive(_ style: String) async throws {
    let page = try await PageInWindow.student(
      mac,
      setUp: """
        updateCourse('sci8', { gradingSystem: '\(style)' }),
        addQuickOb('sci8', 'st1', 'Private words here', [], 'concern', null)
        """)
    defer { page.close() }
    let says = try await page.studentShown()
    let (student, figures) = (says.student, says.figures)
    try #require(!student.designations.isEmpty && !student.number.isEmpty && !figures.birthday.isEmpty)
    let tags = student.designations.map { "\($0.code) \($0.name)" }
    for words in [student.name, student.pronouns, student.number, figures.birthday] + tags {
      #expect(page.has(words))
    }
    #expect(page.has(Labels.iep) == student.designations.contains(where: \.needsIep))
    #expect((figures.level == nil) == (style == "letter") && (figures.letter == nil) == (style == "proficiency"))
    if let level = figures.level { #expect(page.has("\(level.text), \(level.word)")) }
    if let letter = figures.letter { #expect(page.has("\(letter.text), \(letter.percent)")) }
    let notes = try await page.desk.door.engine.value(
      [String].self, "getStudentQuickObs('sci8', 'st1').map(note => note.text)")
    #expect(notes?.contains("Private words here") == true)
    for tab in says.tabs {
      try await page.open(studentTab: tab.name)
      #expect(notes?.contains(where: page.has) == false)
    }
  }

  // B2, and the last tab of A2: Next keeps the tab, which opens next time too. At each end VoiceOver hears it is off.
  @Test func nextGoesToTheEndOfTheClass() async throws {
    let page = try await PageInWindow.student(mac, at: 25)
    let all = try await PageInWindow.students(page.desk)
    try await page.open(studentTab: "Grades")
    try await until { page.spoken.canPress("\(Labels.next): \(all[26].name)") }
    #expect(page.spoken.canPress("\(Labels.previous): \(all[24].name)"))
    try page.spoken.press("\(Labels.next): \(all[26].name)")
    #expect(page.desk.place == .student(all[26].id))
    #expect(try await page.studentShown().student == all[26])
    #expect(page.isOn(studentTab: "Grades"))
    #expect(page.spoken.words.contains(Labels.next) && !page.spoken.canPress(Labels.next))
    page.desk.place = .student(all[0].id)
    try await page.studentShown()
    #expect(page.spoken.words.contains(Labels.previous) && !page.spoken.canPress(Labels.previous))
    #expect(page.isOn(studentTab: "Grades"))
    page.close()
    // Opened another time, it is on the tab last opened, whose part is in today's FullVision.
    let again = try await PageInWindow.student(mac, at: 3)
    defer { again.close() }
    #expect(again.isOn(studentTab: "Grades") && again.has(Labels.notBuilt))
    try again.spoken.press(Labels.openToday)
    #expect(again.opened == ["https://fullvision.ca/student?id=\(all[3].id.rawValue)&course=sci8&tab=grades"])
  }

  // D2 D8 D9: the arrows go round, and Home and End go to the ends. VoiceOver hears tabs, one of them open.
  @Test func theTabsMoveByKeyAndWorkComesAndGoes() async throws {
    let page = try await PageInWindow.student(mac)
    defer { page.close() }
    #expect(page.studentTabs.count == 6 && page.studentTabs.count(where: \.isOpen) == 1)
    #expect(Set(page.studentTabs.map(\.role)) == ["AXRadioButton"])
    // Tab, as the teacher presses it, until the tabs have the keyboard.
    for _ in 0..<12 {
      try page.spoken.key("\t", 48)
      try await Task.sleep(for: .milliseconds(50))
      try page.spoken.key("\u{F72B}", 119)
      try await Task.sleep(for: .milliseconds(100))
      if page.isOn(studentTab: "Learner Profile") { break }
    }
    #expect(page.isOn(studentTab: "Learner Profile"))
    for (key, code, name) in [
      ("\u{F703}", UInt16(124), "Overview"), ("\u{F702}", 123, "Learner Profile"), ("\u{F702}", 123, "Observations"),
      ("\u{F729}", 115, "Overview"),
    ] {
      try page.spoken.key(key, code)
      try await until { page.isOn(studentTab: name) }
    }
    // Work goes when the class takes none and none is in. If it was open, Overview opens.
    try await page.open(studentTab: "Work")
    _ = try await page.desk.door.engine.call(
      """
      saveDemoStudentWork('sci8', { course: { send_work: false }, assessments: [], submissions: [] }),
      setActiveTerm('sci8', null)
      """)
    try await until { page.isOn(studentTab: "Overview") }
    #expect(page.studentTabs.count == 5 && !page.studentTabs.contains { $0.words.hasPrefix("Work") })
  }

  // C6: a press opens the titles, and Escape puts them away.
  @Test func aCountOpensItsTitles() async throws {
    let page = try await PageInWindow.student(
      mac, setUp: "[0, 1].forEach(at => setAssignmentStatus('sci8', 'st1', getAssessments('sci8')[at].id, 'NS'))")
    defer { page.close() }
    let missing = try await page.studentShown().figures.missing
    try #require(missing.count >= 2)
    try page.spoken.press("\(missing.count) \(Shared.missing)")
    try await until { page.openTitles != nil }
    let window = try #require(page.openTitles)
    let words = page.spoken.parts(of: window).compactMap { SpokenWindow.asked($0, "accessibilityValue") as? String }
    #expect(words.filter(missing.contains) == missing)
    let escape = try #require(
      NSEvent.keyEvent(
        with: .keyDown, location: .zero, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime,
        windowNumber: window.windowNumber, context: nil, characters: "\u{1B}", charactersIgnoringModifiers: "\u{1B}",
        isARepeat: false, keyCode: 53))
    window.sendEvent(escape)
    try await until { page.openTitles == nil }
  }

  // The next student's page is empty until their own answer is here.
  @Test func nothingOfTheLastStudentStays() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let all = try await PageInWindow.students(desk)
    let model = StudentModel(desk, PageInWindow.studentClass)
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
    let page = try await PageInWindow.student(
      mac, setUp: "saveStudents('sci8', [...getStudents('sci8'), { ...getStudents('sci8')[0], id: 'stnew1' }])")
    defer { page.close() }
    page.desk.place = .student(Door.StudentId(rawValue: "stnew1"))
    try await page.studentShown()
    try await page.open(studentTab: "Work")
    let server = Door.StudentId(rawValue: "f1000000-0000-4000-8000-000000000001")
    _ = try await page.desk.door.engine.call(
      "_rekey('sci8', 'student', 'stnew1', '\(server.rawValue)', null), setActiveTerm('sci8', null)")
    var (isBlank, looks) = (false, 0)
    try await until {
      isBlank = isBlank || page.studentTabs.isEmpty
      looks += page.desk.place == .student(server) ? 1 : 0
      return looks > 10
    }
    #expect(!isBlank && page.isOn(studentTab: "Work"))
  }

  // A8: a term chosen in Reports doesn't carry over: the figures are the year's.
  @Test func everyFigureIsTheYearSoFar() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let all = try await PageInWindow.students(desk)
    let id = all[0].id
    desk.place = .student(id)
    let year = try await PageInWindow.studentSays(desk, of: id).figures
    try await desk.door.showTerm(PageInWindow.studentClass, term: 1)
    try #require(try await PageInWindow.studentSays(desk, of: id).figures != year)
    let model = StudentModel(desk, PageInWindow.studentClass)
    await model.read(.init(student: id, tab: "", version: 0))
    #expect(model.shown?.figures == year)
  }

  // Another class is open: this one opens, once. An archived one says so and opens today's.
  @Test(arguments: [false, true]) func theClassOpensUnlessItIsArchived(_ isArchived: Bool) async throws {
    let desk = try await PageInWindow.demoDesk(
      mac,
      setUp: """
        saveCourses({ ...COURSES, sci8b: { ...COURSES.sci8, id: 'sci8b', name: 'Block B', archived: \(isArchived) } }),
        saveStudents('sci8b', getStudents('sci8')), saveAssessments('sci8b', getAssessments('sci8'))
        """)
    let id = try await PageInWindow.students(desk)[0].id
    desk.place = .student(id)
    let other = Door.ClassId(rawValue: "sci8b")
    let page = PageInWindow(desk, showing: StudentPage(desk: desk, classId: other, studentId: id))
    defer { page.close() }
    try await page.shows(isArchived ? Labels.archived : Labels.writeComments)
    #expect(try await desk.door.openClassId() == (isArchived ? PageInWindow.studentClass : other))
    if isArchived {
      try page.spoken.press(Labels.openToday)
      #expect(page.opened == ["https://fullvision.ca/student?id=\(id.rawValue)&course=sci8b"])
    }
  }

  // A5 B1 B3 C10: what opens in today's FullVision, the way back, and a student who isn't in the class.
  @Test(arguments: [true, false]) func theLinksOpenTheRightPages(_ hasPage: Bool) async throws {
    let page = try await PageInWindow.student(
      mac, setUp: "saveReturnSettings('sci8', { student_page_enabled: \(hasPage) })")
    defer { page.close() }
    let id = try await page.studentShown().student.id.rawValue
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
    page.desk.place = .student(Door.StudentId(rawValue: "nobody"))
    try await page.shows(Labels.notFound)
    #expect(page.has(Labels.notFoundWhy) && page.studentTabs.isEmpty)
    try page.spoken.press(Labels.toDashboard)
    #expect(page.desk.place == .page(.dashboard))
  }
}
