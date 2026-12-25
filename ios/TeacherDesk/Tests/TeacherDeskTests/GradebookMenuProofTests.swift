import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The menus on a score and a title, and the Competencies view, in the Mac's Gradebook, line by line
/// (docs/plans/gradebook-parity.md, F5 and sections G and H).
@MainActor @Suite(.inTime)
struct GradebookMenuProofTests {
  let mac: OneMac
  init() throws { mac = try OneMac() }

  private func place(_ row: Int, _ column: Int) -> Rules.Place {
    Rules.Place(row: Double(row), column: Double(column))
  }

  private func returned(_ page: GridInWindow, _ id: String) async throws -> [String] {
    try await page.desk.door.readReturned(
      page.page.classId, assessmentId: Door.AssessmentId(rawValue: id), studentIds: page.sheet.rows.map(\.student.id)
    ).names
  }

  // G3 F5 G10: Return gives the grades in one click. Take Back on one can be undone, and taking
  // them all back asks first.
  @Test func gradesAreReturnedAndTakenBack() async throws {
    let page = try await GridInWindow(mac)
    let (lab, maya) = (try page.column("sci8a21"), try page.row("Maya"))
    let before = try await returned(page, "sci8a21")
    page.grid.menus.titleChose(.return, try page.work(lab))
    try await until { try await returned(page, "sci8a21").count == before.count + 2 }
    try await page.settle()
    #expect(page.model.asked == nil && !page.mark(maya, lab).waiting.draft)
    // One grade, kept by Undo and then taken back.
    page.grid.menus.cellChose(.takeBack, try page.score(place(maya, lab)))
    try await page.settle()
    page.model.takeBack()
    try await page.settle()
    try await page.run("0")
    #expect(try await returned(page, "sci8a21").contains("Maya") && !page.mark(maya, lab).waiting.draft)
    page.grid.menus.cellChose(.takeBack, try page.score(place(maya, lab)))
    // It goes after six seconds, which are for changing your mind.
    try await Task.sleep(for: .seconds(4))
    try await until {
      try await page.settle()
      return page.mark(maya, lab).waiting.draft
    }
    // All of them, once Yes is pressed.
    let left = try await returned(page, "sci8a21")
    #expect(!left.isEmpty)
    page.grid.menus.titleChose(.takeBack, try page.work(lab))
    try await until { page.model.asked != nil }
    let asked = try #require(page.model.asked)
    #expect(try await returned(page, "sci8a21") == left)
    await asked.yes()
    #expect(try await returned(page, "sci8a21").isEmpty)
  }

  // G1 G2: a click on the leaning end of a title is its own column's, which stays lit while its menu is open.
  @Test func aSlantedTitleActsOnItsOwnColumn() async throws {
    let page = try await GridInWindow(mac)
    let layout = page.page.shown.layout
    var (asked, lit): (Rules.Work?, [Int?]) = (nil, [])
    page.grid.menus.title = { [grid = page.grid] work in
      asked = work
      // The pointer goes down to a line of the menu.
      grid.hover(grid.cells.convert(NSPoint(x: layout.names + 5, y: layout.head + 90), to: nil))
      lit = [grid.marks.hoverColumn, grid.cells.marks.hoverColumn, grid.marks.hoverRow]
      return MenuAsked()
    }
    // Up at the top of the titles, the title over column 2 has leaned over the columns to its right.
    let at = NSPoint(x: layout.columns[2].left + layout.columns[2].width / 2 + layout.lean * 0.8, y: layout.head * 0.2)
    #expect(try #require(layout.column(at: at.x)) > 3)
    try await page.click(at: at, in: page.grid.heads)
    try await until { asked != nil && !page.grid.isMenuOpen }
    #expect(asked == (try page.work(2)))
    #expect(lit == [2, 2, nil])
    #expect(page.grid.marks.hoverColumn != 2)
  }

  // G9: the marks can be taken back after the app is opened again, but not from a cell changed since.
  @Test func blankMarksAreTakenBackAfterReopening() async throws {
    let id = "sci8-quiz-growth-explain"
    let first = try await GridInWindow(mac)
    let blank = first.sheet.rows.indices.filter { first.mark($0, 1).shown.kind == .none }
    #expect(try first.column(id) == 1 && blank.count > 2)
    first.grid.menus.titleChose(.missing, try first.work(1))
    try await until { first.model.told != nil }
    try await first.settle()
    first.grid.menus.cellChose(.late, try first.score(place(blank[0], 1)))
    try await first.settle()
    let page = try await GridInWindow(mac)
    #expect(blank.dropFirst().allSatisfy { page.mark($0, 1).shown.text == "M" })
    page.grid.menus.titleChose(.undoBlanks, try page.work(1))
    try await until {
      try await page.settle()
      return page.mark(blank[1], 1).shown.kind == .none
    }
    #expect(blank.dropFirst().allSatisfy { page.mark($0, 1).shown.kind == .none })
    #expect(try await page.saved(blank[0], 1).status == .late)
  }

  // MARK: Competencies

  // H6: points with their total, and the %.
  @Test func pointsShowTheirTotalAndPercent() async throws {
    let page = try await GridInWindow(mac, .competencies)
    let column = try page.column("sci8q12")
    let points = page.sheet.rows[0].scores[column].points
    #expect(points == Door.PointsShown(points: "8", outOf: "10", percent: "80.0%", bonus: false))
  }

  // H7: criteria that disagree show the lowest, until they agree.
  @Test func criteriaThatDisagreeShowTheLowest() async throws {
    let page = try await GridInWindow(
      mac, .competencies,
      setUp: """
        (() => {
          const all = getRubrics('sci8');
          const [first, second] = all.find(r => r.id === 'rub_sci8_lab').criteria;
          second.tagIds = [...first.tagIds];
          globalThis.levels = (a, b) => {
            upsertScore('sci8', 'st1', 'sci8a1', first.id, a, '2026-03-20', 'summative', '');
            upsertScore('sci8', 'st1', 'sci8a1', second.id, b, '2026-03-20', 'summative', '');
          };
          saveRubrics('sci8', all);
          levels(4, 2);
        })()
        """)
    try await page.desk.door.setRubricColumns(page.page.classId, columns: .competencies)
    try await page.settle()
    let column = try page.column("sci8a1")
    let mixed = try #require(page.sheet.rows[0].scores[column].level)
    #expect(mixed.mixed && mixed.text == "2")
    try await page.run("(levels(2, 2), Grader.returnGrades('sci8', 'sci8a1', ['st1']))")
    let agreed = try #require(page.sheet.rows[0].scores[column].level)
    #expect(!agreed.mixed && agreed.text == "2")
  }

  // H12: C or 1 is Complete, I or X is Incomplete.
  @Test func completeIsMarkedByLetter() async throws {
    let page = try await GridInWindow(mac, .competencies)
    let column = try page.column("sci8-quiz-journal-check")
    let rows = page.sheet.rows.indices.filter { ![.missing, .excused].contains(page.mark($0, column).shown.kind) }
      .prefix(4)
    for (row, (key, isComplete)) in zip(rows, [("c", true), ("i", false), ("1", true), ("x", false)]) {
      page.model.choose(place(row, column))
      try await page.press(key)
      #expect(try await page.saved(row, column).complete == isComplete)
      #expect(page.mark(row, column).shown.text == (isComplete ? "✓" : "✗"))
    }
  }

  // H14: a rubric's competency is not typed on.
  @Test func aRubricsCompetencyIsNotTypedOn() async throws {
    let page = try await GridInWindow(mac, .competencies)
    try await page.desk.door.setRubricColumns(page.page.classId, columns: .competencies)
    try await page.settle()
    let column = try page.column("sci8a1")
    let was = try await page.saved(0, column)
    page.model.choose(place(0, column))
    try await page.press("3")
    #expect(try await page.saved(0, column) == was)
  }

  // F1 G4: Edit Score on work with no box here, and Grade This Assessment, open the Grader. Missing work keeps its words.
  @Test func theMenusOpenTheGrader() async throws {
    let page = try await GridInWindow(mac)
    let (rubric, points) = (try page.column("sci8a3"), try page.column("sci8q12"))
    page.grid.menus.cellChose(.edit, try page.score(place(2, rubric)))
    try await page.settle()
    #expect(page.model.grading?.shown.cell == page.page.cell(2, rubric))
    page.model.grading = nil
    page.grid.menus.cellChose(.missing, try page.score(place(1, points)))
    page.grid.menus.cellChose(.edit, try page.score(place(1, points)))
    try await page.settle()
    #expect(page.model.grading == nil && page.model.said?.words.hasPrefix("Marked Missing.") == true)
    page.grid.menus.titleChose(.grade, try page.work(points))
    try await until { page.model.grading != nil }
    #expect(page.model.grading?.shown.cell == page.page.cell(0, points) && page.model.place == place(0, points))
  }

  // H15: a score, its student's Overall and the Class Average change in the same showing.
  @Test func aScoreAndItsAveragesChangeTogether() async throws {
    let page = try await GridInWindow(mac, .competencies)
    let column = try page.column("sci8-quiz-growth-explain")
    let (was, average, level) = (
      page.sheet.rows[0].overall, page.sheet.pieces[1].columns[0].average, page.sheet.rows[0].scores[column].level
    )
    #expect(level?.level != 1)
    page.model.choose(place(0, column))
    try await page.press("1")
    #expect(page.sheet.rows[0].scores[column].level?.text == "1")
    #expect(page.sheet.rows[0].overall.sortsBy != was.sortsBy)
    #expect(page.sheet.pieces[1].columns[0].average != average)
    let door = page.desk.door
    #expect(
      try await door.readOverall(page.page.classId, studentId: page.sheet.rows[0].student.id)
        == page.sheet.rows[0].overall)
  }
}
