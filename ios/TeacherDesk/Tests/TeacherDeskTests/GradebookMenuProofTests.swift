import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The menus on a score and a title, and the Competencies view, in the Mac's Gradebook, line by line
/// (docs/plans/gradebook-parity.md, F5 and sections G and H).
@MainActor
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

  // G3 F5 G10: Return names who is waiting and gives the grades in one click. Take Back on one can be undone, and
  // taking them all back asks first.
  @Test func gradesAreReturnedAndTakenBack() async throws {
    let page = try await GridInWindow(mac)
    let (lab, maya) = (try page.column("sci8a21"), try page.row("Maya"))
    let before = try await returned(page, "sci8a21")
    var menu = await page.grid.menus.title(try page.work(lab))
    #expect(menu.groups.joined().contains { $0.name == "Return 2 Graded" })
    #expect(menu.note.contains("Liv") && menu.note.contains("Maya"))
    #expect(
      !(await page.grid.menus.cell(try page.score(place(maya, lab)))).groups.joined().contains {
        $0.name == "Take Back"
      })
    page.grid.menus.titleChose(.return, try page.work(lab))
    try await until { try await returned(page, "sci8a21").count == before.count + 2 }
    try await page.settle()
    #expect(page.model.asked == nil && !page.mark(maya, lab).waiting.draft)
    menu = await page.grid.menus.title(try page.work(lab))
    #expect(!menu.groups.joined().contains { $0.id == "return" } && menu.note.isEmpty)
    // One grade, kept by Undo and then taken back.
    #expect(
      (await page.grid.menus.cell(try page.score(place(maya, lab)))).groups.joined().contains { $0.name == "Take Back" }
    )
    page.grid.menus.cellChose(.takeBack, try page.score(place(maya, lab)))
    try await page.settle()
    #expect(page.model.told?.words == "Taking back from Maya")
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
    #expect(asked.question.title == "Take Back \(left.count) \(left.count == 1 ? "Grade" : "Grades")?")
    #expect(left.allSatisfy { asked.question.message.contains($0) })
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

  // G6 G7: Edit Assessment Details and Print open that work, in that class, in today's FullVision.
  @Test func editAndPrintOpenTheWork() async throws {
    let page = try await GridInWindow(mac)
    let work = try #require(page.model.shown?.work(under: try page.column("sci8q12")))
    let lines = (await page.model.titleMenu(work)).groups.joined().map(\.name)
    #expect(lines.contains("Edit Assessment Details") && lines.contains("Print Scores"))
    await page.model.choose(.edit, on: work)
    let title = page.sheet.pieces[try page.column("sci8q12")].assessment.title
    try await until { page.desk.making?.shown.isEdit == true && page.desk.making?.shown.title == title }
    page.desk.making = nil
    await page.model.choose(.print, on: work)
    try await until { page.desk.place == .page(.assignments) && page.desk.workLink?.print == work.assessmentId }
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
    #expect(
      (await page.grid.menus.title(try page.work(1))).groups.joined().contains { $0.name == "Undo Marking Blank Cells" }
    )
    page.grid.menus.titleChose(.undoBlanks, try page.work(1))
    try await until {
      try await page.settle()
      return page.mark(blank[1], 1).shown.kind == .none
    }
    #expect(blank.dropFirst().allSatisfy { page.mark($0, 1).shown.kind == .none })
    #expect(try await page.saved(blank[0], 1).status == .late)
    #expect(!(await page.grid.menus.title(try page.work(1))).groups.joined().contains { $0.id == "undoBlanks" })
  }

  // MARK: Competencies

  // H1 H2 H5: each assessment's heading and its columns, and the choice of rubric columns, kept for the class.
  @Test func eachCompetencyHasAColumnUnderItsAssessment() async throws {
    let page = try await GridInWindow(
      mac, .competencies,
      setUp: """
        saveAssessments('sci8', getAssessments('sci8').map(a =>
          a.id === 'sci8-quiz-growth-explain' ? { ...a, weight: 2 } : a))
        """)
    func piece(_ id: String) throws -> Rules.SheetPiece {
      try #require(page.sheet.pieces.first { $0.assessment.id.rawValue == id })
    }
    let quiz = try piece("sci8-quiz-growth-explain")
    #expect(quiz.columns.count == 3 && quiz.columns.allSatisfy { $0.row?.takes == .row && $0.row?.isCode == true })
    #expect(quiz.badges == ["2×"] && !quiz.assessment.assignedShort.isEmpty)
    #expect(try piece("sci8a1").category?.name.isEmpty == false)
    #expect(try piece("sci8q12").badges == ["/ 10"] && piece("sci8q4").badges == ["✓/✗"])
    // Work with one score has one column, named for what it feeds.
    let points = try piece("sci8q12").columns
    #expect(points.count == 1 && points[0].row?.takes == .piece && points[0].row?.name != "No Competency")
    #expect(try piece("sci8a13").columns[0].row?.name == "No Competency")
    // The line between two assessments lies across the edge, and pointing at a code lights nothing.
    let start = try #require(page.page.shown.layout.columns.firstIndex { $0.startsGroup })
    let edge = page.grid.cells.box(1, start)
    #expect(
      try Drawn(page.grid.cells, NSRect(x: edge.minX - 1, y: edge.minY, width: 1, height: 9)).count(Look.border2) > 0)
    page.grid.hover(page.grid.heads.convert(NSPoint(x: 20, y: page.page.shown.layout.head - 12), to: nil))
    #expect(page.grid.marks == GridMarks(hasKeyboard: true))
    // By criterion at first, and by competency once chosen, for this class.
    #expect(page.sheet.hasRubrics && page.sheet.rubrics == .criteria)
    let byCriterion = try piece("sci8a1").columns
    #expect(byCriterion.allSatisfy { $0.row?.isCode == false })
    let heads = try Drawn(page.grid.heads, page.grid.heads.bounds)
    try await page.desk.door.setRubricColumns(page.page.classId, columns: .competencies)
    try await page.settle()
    #expect(try piece("sci8a1").columns.allSatisfy { $0.row?.isCode == true })
    #expect(try Drawn(page.grid.heads, page.grid.heads.bounds) != heads)
    let again = try await GridInWindow(mac, .competencies)
    #expect(again.sheet.rubrics == .competencies)
  }

  // H6: points with their total, and the % under them.
  @Test func pointsShowTheirTotalAndPercent() async throws {
    let page = try await GridInWindow(mac, .competencies)
    let column = try page.column("sci8q12")
    let points = page.sheet.rows[0].scores[column].points
    #expect(points == Door.PointsShown(points: "8", outOf: "10", percent: "80.0%", bonus: false))
    page.grid.reveal(place(0, column))
    #expect(try page.drawn(0, column).lines == 2)
  }

  // H7: criteria that disagree show the lowest, striped. Once they agree the stripes go.
  @Test func criteriaThatDisagreeShowTheLowestStriped() async throws {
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
    page.grid.reveal(place(0, column))
    // A draft has no fill to stripe, and its dashes are its words' colour.
    #expect(page.mark(0, column).waiting.draft)
    let draft = try page.drawn(0, column)
    #expect(try draft.count(Look.markWords(2)) > draft.count(Look.mark2) * 2)
    try await page.run("Grader.returnGrades('sci8', 'sci8a1', ['st1'])")
    #expect(!page.mark(0, column).waiting.draft)
    let striped = try page.drawn(0, column).count(Look.mark2)
    try await page.run("(levels(2, 2), Grader.returnGrades('sci8', 'sci8a1', ['st1']))")
    let agreed = try #require(page.sheet.rows[0].scores[column].level)
    #expect(!agreed.mixed && agreed.text == "2")
    #expect(try striped > 0 && page.drawn(0, column).count(Look.mark2) > striped * 5 / 4)
  }

  // H12: C or 1 is Complete, I or X is Incomplete, and each moves down.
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
      #expect(page.model.place == place(row + 1, column) && page.model.box == nil)
    }
  }

  // H14: a rubric's competency is not typed on: the cell says where to open it.
  @Test func aRubricsCompetencySaysWhereToOpenIt() async throws {
    let page = try await GridInWindow(mac, .competencies)
    try await page.desk.door.setRubricColumns(page.page.classId, columns: .competencies)
    try await page.settle()
    let column = try page.column("sci8a1")
    let was = try await page.saved(0, column)
    page.model.choose(place(0, column))
    try await page.press("3")
    #expect(page.model.said?.words == "Scored on the rubric. Press Return to open it.")
    #expect(page.grid.bubble?.said == page.model.said)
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

  // Typed down from its title, a column of rubric work says to press Return, and Return opens the Grader.
  @Test func returnOpensTheGraderDownAColumn() async throws {
    let page = try await GridInWindow(mac)
    let column = try page.column("sci8a3")
    page.model.typeDown(column)
    try await page.settle()
    #expect(page.model.box == nil && page.model.said?.words == "Scored on the rubric. Press Return to open it.")
    try await page.press("Enter")
    #expect(page.model.grading?.shown.cell == page.page.cell(0, column) && page.model.isTypingDown == false)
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
