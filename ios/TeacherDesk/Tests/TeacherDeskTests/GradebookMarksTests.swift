import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// No mark is lost, and none goes to the wrong student, when the rows move or the teacher leaves.
@MainActor
struct GradebookMarksTests {
  let mac: OneMac
  init() throws { mac = try OneMac() }

  private static let test = "sci8q12"
  /// Work some students are still to be graded on, with no rubric, and the class with nothing else in it.
  private static let work = "sci8a21"
  private static let only = """
    saveAssessments('sci8', getAssessments('sci8').filter(a => a.id === '\(work)').map(({ rubricId, ...a }) => a))
    """

  /// Takes a student out of the class, as another device would: every row under them moves up.
  private func takeOut(_ row: Int, _ page: GridInWindow) -> String {
    "saveStudents('sci8', getStudents('sci8').filter(s => s.id !== '\(page.sheet.rows[row].student.id.rawValue)'))"
  }

  private func shown(_ page: GridInWindow, _ student: Rules.SheetRow, _ work: String) async throws -> String {
    try await page.desk.door.readCellShown(
      page.page.classId, studentId: student.student.id, assessmentId: Door.AssessmentId(rawValue: work)
    ).text
  }

  // Under To Grade a level takes its student off the page. The next digit is the next student's.
  @Test func theNextLevelIsTheNextStudentsWhenTheLastOneLeavesThePage() async throws {
    let page = try await GridInWindow(mac, .competencies, setUp: Self.only)
    page.model.show(.toGrade)
    try await page.settle()
    let students = page.sheet.rows
    let was = try await shown(page, students[2], Self.work)
    try await page.choose(0, 0)
    try await page.press("3")
    try #require(page.sheet.rows.map(\.student.id) == students.dropFirst().map(\.student.id))
    #expect(page.model.place?.row == 0)
    try await page.press("4")
    #expect(try await shown(page, students[0], Self.work) == "3.0")
    #expect(try await shown(page, students[1], Self.work) == "4.0")
    #expect(try await shown(page, students[2], Self.work) == was)
  }

  // The box moves with its student, and what is in it: so do the words beside a score that was not saved.
  @Test func theBoxAndItsWordsStayWithTheStudent() async throws {
    let page = try await GridInWindow(mac)
    let column = try page.column(Self.test)
    let (typed, next) = (page.sheet.rows[3], page.sheet.rows[4])
    let was = try await shown(page, typed, Self.test)
    try await page.choose(3, column)
    try await page.press("9")
    try await page.run(takeOut(0, page))
    #expect(page.grid.field?.frame == page.grid.cells.box(2, column))
    #expect(page.grid.field?.text.stringValue == "9")
    try await page.press("9", "9", "Enter")
    #expect(page.model.box?.at.cell.studentId == next.student.id)
    #expect(page.model.said?.words.hasPrefix("\(typed.student.name): 999 was not saved.") == true)
    let high = try #require(page.grid.bubble).frame.minY
    try await page.run(takeOut(0, page))
    #expect(page.grid.bubble?.frame.minY == high - page.page.shown.layout.row)
    try await page.press("7", "Enter")
    #expect(try await shown(page, typed, Self.test) == was)
    #expect(try await shown(page, next, Self.test) == "7")
  }

  // A score gone to and the keys after it, and a click, made while the rows are moving, are for the student who was under the pointer.
  @Test func whatWaitsItsTurnLandsOnItsStudent() async throws {
    let page = try await GridInWindow(mac)
    let (column, student, script) = (try page.column(Self.test), page.sheet.rows[2], takeOut(0, page))
    let was = try await shown(page, page.sheet.rows[3], Self.test)
    page.model.inTurn {
      _ = try? await page.desk.door.engine.call(script)
      await page.model.read()
    }
    try await page.choose(2, column)
    try await page.press("6", "Escape", "6", "Enter")
    #expect(try await shown(page, student, Self.test) == "6")
    #expect(try await shown(page, page.sheet.rows[2], Self.test) == was)
    let (clicked, again) = (page.sheet.rows[2], takeOut(0, page))
    page.model.inTurn {
      _ = try? await page.desk.door.engine.call(again)
      await page.model.read()
    }
    try await page.click(2, column)
    #expect(page.model.grading?.shown.cell.studentId == clicked.student.id)
  }

  // A level from another device takes a student off the page while their box is open: what was typed is saved, and is theirs.
  @Test func aBoxWhoseStudentLeavesThePageSaves() async throws {
    let page = try await GridInWindow(mac, setUp: Self.only)
    page.model.show(.toGrade)
    try await page.settle()
    let student = page.sheet.rows[0]
    try await page.choose(0, 0)
    try await page.press("4")
    try #require(page.grid.field != nil)
    _ = try await page.desk.door.typeLevel(page.page.cell(0, 0), level: 2)
    try await page.settle()
    try #require(!page.sheet.rows.contains { $0.student.id == student.student.id })
    try await page.settle()
    #expect(page.model.box == nil && page.grid.field == nil)
    #expect(try await shown(page, student, Self.work) == "4.0")
  }

  // A menu acts on the score and the work it was opened on, though the rows and columns move before it closes.
  @Test func aMenuActsOnWhatItWasOpenedOn() async throws {
    let page = try await GridInWindow(mac)
    let (grid, menus, column) = (page.grid, page.grid.menus, try page.column(Self.test))
    let (student, goes) = (page.sheet.rows[2], takeOut(0, page))
    grid.menus.cell = { score in
      let asked = await menus.cell(score)
      try? await page.run(goes)
      return asked
    }
    grid.menus.title = { work in
      let asked = await menus.title(work)
      try? await page.run("saveAssessments('sci8', getAssessments('sci8').filter(a => a.id !== '\(Self.work)'))")
      return asked
    }
    // Chooses its line in place of the teacher: one of Apple's menus would hold the test up.
    var line = "Mark Missing"
    grid.menus.open = { menu, _, _ in menu.performActionForItem(at: menu.indexOfItem(withTitle: line)) }
    grid.reveal(Rules.Place(row: 2, column: Double(column)))
    let box = grid.cells.box(2, column)
    try page.menuClick(at: NSPoint(x: box.midX, y: box.midY), in: grid.cells)
    try await until { try await shown(page, student, Self.test) == "M" }

    line = "View Class Results"
    try #require(page.column(Self.work) < column)
    grid.askTitleMenu(on: column, at: .zero)
    try await until { page.model.results.openOn != nil }
    #expect(page.model.results.openOn?.rawValue == Self.test)
  }
}
