import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.StudentLabels

/// The Student page on the Mac, its first step: the header and the tabs (docs/plans/student-parity.md).
@MainActor @Suite(.inTime)
struct StudentTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  // C1-C3 C7 D1 D4-D7: every word is the rules' own, in each grading style. A note's words are on
  // Observations alone, and a private one's there only once it is shown.
  @Test(arguments: ["proficiency", "letter", "both"]) func itSaysWhatTheRulesGive(_ style: String) async throws {
    let page = try await PageInWindow.student(
      mac,
      setUp: """
        updateCourse('sci8', { gradingSystem: '\(style)' }),
        saveStudents('sci8', getStudents('sci8').map(one => one.id === 'st1' ? { ...one, designations: ['Q'] } : one)),
        addQuickOb('sci8', 'st1', 'Private words here', [], 'concern', null)
        """)
    defer { page.close() }
    let says = try await page.studentShown()
    let (student, figures) = (says.student, says.figures)
    for words in [student.name] + says.facts.map(\.text) { #expect(page.has(words)) }
    #expect((figures.level == nil) == (style == "letter") && (figures.letter == nil) == (style == "proficiency"))
    if let level = figures.level { #expect(page.has("\(level.text), \(level.word)")) }
    if let letter = figures.letter { #expect(page.has("\(letter.text), \(letter.percent)")) }
    let notes = try await page.desk.door.engine.value(
      [String].self, "getStudentQuickObs('sci8', 'st1').map(note => note.text)")
    let secret = "Private words here"
    try #require(notes?.contains(secret) == true)
    for tab in says.tabs {
      try await page.open(studentTab: tab.name)
      // Words only the tab's own answer brings: until then there is nothing on it to find.
      try await page.shows(filled(tab.id))
      let found = notes?.filter(page.has) ?? []
      if tab.id == .evidence {
        #expect(!found.isEmpty && !found.contains(secret), "\(tab.name): \(found)")
      } else {
        #expect(found.isEmpty, "\(tab.name): \(found)")
      }
    }
  }

  private func filled(_ tab: Rules.StudentTabId) -> String {
    switch tab {
    case .overview: Labels.overviewFoot
    case .comps: Labels.competenciesFoot
    case .grades: Labels.gradesFoot
    case .work: Labels.allWork
    case .evidence: Labels.notesFoot
    case .profile: "your private note never appear on the Overview"
    }
  }

  // The next student's page is empty until their own answer is here.
  @Test func nothingOfTheLastStudentStays() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let all = try await PageInWindow.students(desk)
    let model = StudentModel(desk, PageInWindow.studentClass)
    desk.place = .student(all[0].id)
    try await model.read(.init(student: all[0].id, tab: "", version: 0))
    #expect(model.shown?.student.id == all[0].id)
    desk.place = .student(all[1].id)
    #expect(model.shown == nil && model.page(of: all[1].id) == nil)
    // An answer for a student the teacher has left is dropped.
    try await model.read(.init(student: all[0].id, tab: "", version: 0))
    #expect(model.shown == nil)
    try await model.read(.init(student: all[1].id, tab: "", version: 0))
    #expect(model.shown?.student.id == all[1].id)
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
    try await model.read(.init(student: id, tab: "", version: 0))
    #expect(model.shown?.figures == year)
  }

  // A5 B1 B3 C10: where the page leads, and a student who isn't in the class.
  @Test(arguments: [true, false]) func thePageLeadsToTheRightPlaces(_ hasPage: Bool) async throws {
    let page = try await PageInWindow.student(
      mac, setUp: "saveReturnSettings('sci8', { student_page_enabled: \(hasPage) })")
    defer { page.close() }
    let id = try await page.studentShown().student.id
    #expect(page.spoken.canPress(Labels.viewAsStudent) == hasPage)
    try page.spoken.press(Labels.writeComments)
    #expect(page.desk.place == .page(.reporting) && page.desk.commentOn == id)
    page.desk.place = .student(id)
    try await page.studentShown()
    try page.spoken.press(Page.dashboard.name)
    #expect(page.desk.place == .page(.dashboard))
    page.desk.place = .student(Door.StudentId(rawValue: "nobody"))
    try await page.shows(Labels.notFound)
    #expect(page.has(Labels.notFoundWhy) && page.studentTabs.isEmpty)
    try page.spoken.press(Labels.toDashboard)
    #expect(page.desk.place == .page(.dashboard))
  }
}
