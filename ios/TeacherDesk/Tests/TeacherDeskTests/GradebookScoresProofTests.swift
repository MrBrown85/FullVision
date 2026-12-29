import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Scores in the Mac's Gradebook, line by line (docs/plans/gradebook-parity.md, sections D to G).
@MainActor @Suite(.inTime)
struct GradebookScoresProofTests {
  let mac: OneMac
  init() throws { mac = try OneMac() }

  // MARK: A student's name

  // D1: the Overall beside a name is in the class's grading style.
  @Test func theOverallFollowsTheGradingStyle() async throws {
    let page = try await GridInWindow(mac)
    let name = try #require(page.grid.cells.accessibilityCell(forColumn: 0, row: 0) as? GridElement)
    #expect(name.accessibilityValue() as? String == "3.1, Proficient")
    for (style, lines) in [("letter", ["B 78.8%"]), ("both", ["3.1", "B 78.8%"])] {
      try await page.run("updateCourse('sci8', { gradingSystem: '\(style)' })")
      let row = page.sheet.rows[0]
      #expect(row.overall.grades.map(\.text) == lines && row.overall.word.isEmpty)
      #expect(try await row.overall == page.desk.door.readOverall(page.page.classId, studentId: row.student.id))
      let said = page.grid.cells.accessibilityCell(forColumn: 0, row: 0) as? GridElement
      #expect(said?.accessibilityValue() as? String == lines.joined(separator: ", "))
    }
  }

  // D13: a student writing a quiz on a later day is passed by, by the column's fill and by their row's.
  @Test func aStudentWritingLaterIsNotMarkedMissing() async throws {
    let page = try await GridInWindow(mac)
    let (column, ethan) = (try page.column("sci8-quiz-plant-growth"), try page.row("Ethan"))
    page.grid.menus.titleChose(.missing, try page.work(column))
    try await until { page.model.told != nil }
    try await page.settle()
    #expect(page.mark(ethan, column).shown.kind == .none)
    #expect(page.sheet.rows.indices.count { page.mark($0, column).shown.text == "M" } == 26)
    page.grid.menus.nameChose("missing All Blank Cells", page.sheet.rows[ethan].student.id)
    try await page.settle()
    #expect(page.mark(ethan, try page.column("sci8-quiz-bean-trial")).shown.text == "M")
    #expect(page.mark(ethan, column).shown.kind == .none)
    #expect(try await page.saved(ethan, column).status == nil)
  }

  // MARK: What a cell and a title show

  // E2 E3: every cell is calc.ts's own words, in each grading style; both grades are stacked.
  @Test func everyCellIsTheGradeMathsOwnWords() async throws {
    let page = try await GridInWindow(mac)
    let rule = """
      Object.fromEntries(getStudents('sci8').flatMap(s => getAssignedAssessments('sci8').map(a =>
        [s.id + ' ' + a.id, assessmentCellValue('sci8', s.id, a).text])))
      """
    for (style, lines) in [("proficiency", 1), ("letter", 1), ("both", 2)] {
      try await page.run("updateCourse('sci8', { gradingSystem: '\(style)' })")
      let words = try #require(try await page.desk.door.engine.value([String: String].self, rule))
      #expect(words.count == 27 * page.sheet.pieces.count)
      for row in page.sheet.rows {
        for (piece, mark) in zip(page.sheet.pieces, row.marks) {
          #expect(mark.shown.text == words["\(row.student.id.rawValue) \(piece.assessment.id.rawValue)"])
        }
      }
      #expect(page.mark(0, 0).shown.lines.count == lines)
    }
    #expect(page.mark(0, 0).shown.lines.first == "2.7" && page.mark(0, 0).shown.lines.last == "67%")
  }

  // E4: M and EXC take the score's place, and L and S sit beside it.
  @Test func statusesReplaceTheScoreAndLateAndSeparateFollowIt() async throws {
    let page = try await GridInWindow(mac)
    let column = try page.column("sci8a10")
    try await page.choose(0, column)
    for (status, said) in [(Rules.CellAction.missing, "Missing"), (.excused, "Excused")] {
      page.grid.menus.cellChose(status, try page.score(Rules.Place(row: 0, column: Double(column))))
      try await page.settle()
      #expect(page.sheet.rows[0].scores[column].spoken.hasSuffix(": \(said)"))
    }
    page.grid.menus.cellChose(.late, try page.score(Rules.Place(row: 0, column: Double(column))))
    try await page.settle()
    #expect(page.mark(0, column).shown.text == "3.0" && page.mark(0, column).shown.late)
    let (pair, aiden) = (try page.column("sci8a21"), try page.row("Aiden"))
    try await page.run(
      """
      saveAssessments('sci8', getAssessments('sci8').map(a =>
        a.id === 'sci8a21' ? { ...a, gradedSeparately: ['st16'] } : a))
      """)
    let cell = page.page.cell(aiden, pair)
    let work = page.sheet.pieces[pair].assessment
    #expect(
      try await page.desk.door.setLevel(cell, rowId: work.rows[0].id, level: Door.Level(level: 3, plusMinus: 0)).saved)
    try await page.settle()
    let olivia = try page.row("Olivia")
    #expect(page.mark(aiden, pair).shown.separate && !page.mark(olivia, pair).shown.separate)
  }

  // E5 E6: ✓ and ✗, a reading level, and a score past extra credit is out of range.
  @Test func marksReadingLevelsAndScoresOutOfRangeLookLikeThemselves() async throws {
    let page = try await GridInWindow(mac)
    let (marks, points) = (try page.column("sci8a13"), try page.column("sci8q12"))
    #expect(page.mark(0, marks).shown.text == "✓" && page.mark(6, marks).shown.text == "✗")
    try await page.run(
      """
      (() => {
        const all = getScores('sci8');
        all.st1.filter(e => e.assessmentId === 'sci8q12').forEach(e => (e.score = 45));
        saveScores('sci8', all);
      })()
      """)
    #expect(page.mark(0, points).shown.outOfRange && page.mark(0, points).shown.text == "45")
    try await page.run(
      """
      (saveDibelsScore('sci8', 'st1', 'sci8q12', 'boy', { orfWrc: 20 }),
        saveAssessments('sci8', getAssessments('sci8').map(a =>
          a.id === 'sci8q12' ? { ...a, scoreMode: 'dibels' } : a)))
      """)
    #expect(page.mark(0, points).shown.kind == .dibels && page.mark(0, points).shown.text == "Intensive")
  }

  // E7 E8: a draft is told from a grade that was returned, and each kind of waiting from the others.
  @Test func draftsAndWaitingHaveTheirMarks() async throws {
    let page = try await GridInWindow(mac)
    let (lab, maya, sofia) = (try page.column("sci8a21"), try page.row("Maya"), try page.row("Sofia"))
    #expect(page.mark(sofia, lab).waiting.toGrade)
    // The same level, a draft and then returned.
    let work = page.sheet.pieces[lab].assessment
    for row in work.rows {
      let level = Door.Level(level: 3, plusMinus: 0)
      #expect(try await page.desk.door.setLevel(page.page.cell(maya, lab), rowId: row.id, level: level).saved)
    }
    try await page.settle()
    #expect(page.mark(maya, lab).waiting.draft && page.mark(maya, lab).shown.level == 3)
    page.grid.menus.titleChose(.return, try page.work(lab))
    try await until {
      try await page.desk.door.readToReturn(
        page.page.classId, assessmentId: work.id,
        studentIds: [page.sheet.rows[maya].student.id]) == nil
    }
    try await page.settle()
    #expect(!page.mark(maya, lab).waiting.draft)
    let (first, jas, jordan) = (try page.column("sci8a1"), try page.row("Jas"), try page.row("Jordan"))
    #expect(page.mark(jordan, first).waiting.asked != nil && page.mark(jas, first).waiting.revising)
  }

  // E9: the Class Average is under every column, on two lines when it is long.
  @Test func theClassAverageIsUnderEveryColumn() async throws {
    let page = try await GridInWindow(mac)
    for (at, piece) in page.sheet.pieces.enumerated() {
      let average = try await page.desk.door.readClassAverage(page.page.classId, assessmentId: piece.assessment.id)
      #expect(page.sheet.pieces[at].columns[0].average.joined() == (average.text.isEmpty ? "—" : average.text))
    }
    let points = try page.column("sci8q12")
    #expect(page.sheet.pieces[points].columns[0].average == ["7.4", "/10"])
  }
}
