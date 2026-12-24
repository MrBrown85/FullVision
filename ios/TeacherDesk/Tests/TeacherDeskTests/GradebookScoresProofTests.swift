import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Scores in the Mac's Gradebook, line by line (docs/plans/gradebook-parity.md, sections D to G).
@MainActor
struct GradebookScoresProofTests {
  let mac: OneMac
  init() throws { mac = try OneMac() }

  // MARK: A student's name

  // D1: the Overall beside a name is in the class's grading style, drawn on as many lines as it has.
  @Test func theOverallFollowsTheGradingStyle() async throws {
    let page = try await GridInWindow(mac)
    let name = try #require(page.grid.cells.accessibilityCell(forColumn: 0, row: 0) as? GridElement)
    #expect(name.accessibilityValue() as? String == "3.1, Proficient")
    #expect(try grade(page, 0).lines == 2)
    for (style, lines) in [("letter", ["B 78.8%"]), ("both", ["3.1", "B 78.8%"])] {
      try await page.run("updateCourse('sci8', { gradingSystem: '\(style)' })")
      let row = page.sheet.rows[0]
      #expect(row.overall.grades.map(\.text) == lines && row.overall.word.isEmpty)
      #expect(try await row.overall == page.desk.door.readOverall(page.page.classId, studentId: row.student.id))
      let said = page.grid.cells.accessibilityCell(forColumn: 0, row: 0) as? GridElement
      #expect(said?.accessibilityValue() as? String == lines.joined(separator: ", "))
      #expect(try grade(page, 0).lines == lines.count)
    }
  }

  /// The right end of a name's row, where the grade is.
  private func grade(_ page: GridInWindow, _ row: Int, wide: CGFloat = 60) throws -> Drawn {
    let layout = page.page.shown.layout
    let left = layout.names - 2 - 14 - wide
    return try Drawn(
      page.grid.people, NSRect(x: left, y: CGFloat(row) * layout.row, width: wide + 14, height: layout.row))
  }

  // D2: in a narrow column the name is drawn whole, and the grade is cut.
  @Test func aNameIsNeverCutForTheGrade() async throws {
    let page = try await GridInWindow(mac, setUp: "updateCourse('sci8', { gradingSystem: 'letter' })")
    let row = try page.row("Darius")
    func name() throws -> Drawn {
      let layout = page.page.shown.layout
      let wide = Ink.width("Darius Thompson", GridMeasure.name)
      return try Drawn(page.grid.people, NSRect(x: 12, y: CGFloat(row) * layout.row, width: wide, height: layout.row))
    }
    let (whole, grade) = (try name(), try grade(page, row, wide: 48))
    try await page.desk.door.setNamesWidth(170)
    try await page.settle()
    #expect(page.page.shown.layout.names == 170)
    #expect(try name() == whole)
    #expect(try self.grade(page, row, wide: 20) != grade)
  }

  // D3: a designation is a small tag after the name, and says itself in full under the pointer.
  @Test func designationsAreTagsThatSayThemselvesInFull() async throws {
    let page = try await GridInWindow(mac)
    let plain = try Drawn(page.grid.people, NSRect(x: 12, y: 0, width: 160, height: 40))
    try await page.run(
      "saveStudents('sci8', getStudents('sci8').map(s => s.id === 'st1' ? { ...s, designations: ['A', 'ELL'] } : s))")
    let student = page.sheet.rows[0].student
    #expect(student.designations.map(\.code) == ["A", "ELL"])
    #expect(try Drawn(page.grid.people, NSRect(x: 12, y: 0, width: 160, height: 40)) != plain)
    let row = NSRect(x: 0, y: 0, width: page.page.shown.layout.names - 2, height: page.page.shown.layout.row)
    let placed = GridNames.placed(student, in: row)
    func tip(_ box: NSRect) -> String {
      page.grid.people.view(
        page.grid.people, stringForToolTip: 0, point: NSPoint(x: box.midX, y: box.midY), userData: nil)
    }
    #expect(placed.tags.map(tip) == ["A — Physically Dependent · IEP · Modified", "ELL — English Language Learner"])
    #expect(tip(placed.name).isEmpty)
  }

  // D13: a student writing a quiz on a later day is passed by, by the column's fill and by their row's.
  @Test func aStudentWritingLaterIsNotMarkedMissing() async throws {
    let page = try await GridInWindow(mac)
    let (column, ethan) = (try page.column("sci8-quiz-plant-growth"), try page.row("Ethan"))
    page.grid.menus.titleChose(.missing, try page.work(column))
    try await until { page.model.told != nil }
    try await page.settle()
    #expect(page.model.told?.words == "26 blank cells marked Missing")
    #expect(page.mark(ethan, column).shown.kind == .none)
    #expect(page.sheet.rows.indices.count { page.mark($0, column).shown.text == "M" } == 26)
    page.grid.menus.nameChose("missing All Blank Cells", page.sheet.rows[ethan].student.id)
    try await page.settle()
    #expect(page.mark(ethan, try page.column("sci8-quiz-bean-trial")).shown.text == "M")
    #expect(page.mark(ethan, column).shown.kind == .none)
    #expect(try await page.saved(ethan, column).status == nil)
  }

  // MARK: What a cell and a title show

  // E1: under a slanted title, its day, its total and Pair or Group; Needs a Category in its own colour.
  @Test func aTitleSaysItsDayTotalAndGroup() async throws {
    let page = try await GridInWindow(mac)
    func line(_ id: String) throws -> String { page.sheet.pieces[try page.column(id)].line }
    func titles() throws -> Drawn { try Drawn(page.grid.heads, page.grid.heads.bounds) }
    #expect(try line("sci8q12").contains(/^Dec \d+ · Out of 10$/))
    #expect(try line("sci8a21").contains(/^Dec \d+ · Pair$/) && line("sci8a23").hasSuffix(" · Group"))
    #expect(try titles().count(Look.mark2Words) == 0)
    let layout = page.page.shown.layout
    #expect(layout.isScores && layout.lean == layout.head)
    try await page.run(
      "saveAssessments('sci8', getAssessments('sci8').map(a => a.id === 'sci8a21' ? { ...a, categoryId: null } : a))")
    let piece = page.sheet.pieces[try page.column("sci8a21")]
    #expect(piece.needs == "Needs a Category")
    #expect(GridMeasure.secondLine(piece).hasSuffix(" · Pair · Needs a Category"))
    #expect(try titles().count(Look.mark2Words) > 0)
  }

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
      #expect(try page.drawn(0, 0).lines == lines)
    }
    #expect(page.mark(0, 0).shown.lines.first == "2.7" && page.mark(0, 0).shown.lines.last == "67%")
  }

  // E4: M and EXC take the score's place, and L and S sit beside it.
  @Test func statusesReplaceTheScoreAndLateAndSeparateFollowIt() async throws {
    let page = try await GridInWindow(mac)
    let column = try page.column("sci8a10")
    try await page.choose(0, column)
    #expect(try page.drawn(0, column).count(Look.markWords(3)) > 0)
    for (status, colour, said) in [
      (Rules.CellAction.missing, Look.score1Dark, "Missing"), (.excused, Look.accentPurple, "Excused"),
    ] {
      page.grid.menus.cellChose(status, try page.score(Rules.Place(row: 0, column: Double(column))))
      try await page.settle()
      let cell = try page.drawn(0, column)
      #expect(try cell.count(colour) > 40 && cell.count(Look.markWords(3)) == 0)
      #expect(page.sheet.rows[0].scores[column].spoken.hasSuffix(": \(said)"))
    }
    page.grid.menus.cellChose(.late, try page.score(Rules.Place(row: 0, column: Double(column))))
    try await page.settle()
    #expect(page.mark(0, column).shown.text == "3.0" && page.mark(0, column).shown.late)
    #expect(try page.drawn(0, column).count(Look.markLate) > 40 && page.drawn(0, column).count(Look.markWords(3)) > 0)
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
    page.grid.reveal(Rules.Place(row: Double(aiden), column: Double(pair)))
    #expect(try page.drawn(aiden, pair).count(Look.markSeparate) > 40)
  }

  // E5 E6: ✓ and ✗, a reading level, and a score past extra credit outlined with a warning.
  @Test func marksReadingLevelsAndScoresOutOfRangeLookLikeThemselves() async throws {
    let page = try await GridInWindow(mac)
    let (marks, points) = (try page.column("sci8a13"), try page.column("sci8q12"))
    page.grid.reveal(Rules.Place(row: 0, column: Double(marks)))
    #expect(page.mark(0, marks).shown.text == "✓" && page.mark(6, marks).shown.text == "✗")
    #expect(try page.drawn(0, marks).count(Look.mark3) > 5 && page.drawn(6, marks).count(Look.mark1) > 5)
    page.grid.reveal(Rules.Place(row: 0, column: 0))
    #expect(try page.drawn(0, points).count(Look.late) == 0)
    try await page.run(
      """
      (() => {
        const all = getScores('sci8');
        all.st1.filter(e => e.assessmentId === 'sci8q12').forEach(e => (e.score = 45));
        saveScores('sci8', all);
      })()
      """)
    #expect(page.mark(0, points).shown.outOfRange && page.mark(0, points).shown.text == "45")
    #expect(try page.drawn(0, points).count(Look.late) > 150)
    try await page.run(
      """
      (saveDibelsScore('sci8', 'st1', 'sci8q12', 'boy', { orfWrc: 20 }),
        saveAssessments('sci8', getAssessments('sci8').map(a =>
          a.id === 'sci8q12' ? { ...a, scoreMode: 'dibels' } : a)))
      """)
    #expect(page.mark(0, points).shown.kind == .dibels && page.mark(0, points).shown.text == "Intensive")
    #expect(try page.drawn(0, points).count(Look.markWords(1)) > 5)
  }

  // E7 E8: a draft is dashes on plain paper, and each kind of waiting has its mark; what came in or was asked is said, with no word of the grader the Mac does not have.
  @Test func draftsAndWaitingHaveTheirMarks() async throws {
    let page = try await GridInWindow(mac)
    func tip(_ row: Int, _ column: Int) -> String {
      let box = page.grid.cells.box(row, column)
      return page.grid.cells.view(
        page.grid.cells, stringForToolTip: 0, point: NSPoint(x: box.midX, y: box.midY), userData: nil)
    }
    let (lab, maya, sofia) = (try page.column("sci8a21"), try page.row("Maya"), try page.row("Sofia"))
    page.grid.reveal(Rules.Place(row: Double(sofia), column: Double(lab)))
    #expect(page.mark(sofia, lab).waiting.toGrade)
    #expect(try page.drawn(sofia, lab).count(Look.activeFill) > 150)
    #expect(tip(sofia, lab).contains(/^Sent .+ photos?\. Click to open in the grader\.$/))
    // The same level, a draft and then returned.
    let work = page.sheet.pieces[lab].assessment
    for row in work.rows {
      let level = Door.Level(level: 3, plusMinus: 0)
      #expect(try await page.desk.door.setLevel(page.page.cell(maya, lab), rowId: row.id, level: level).saved)
    }
    try await page.settle()
    page.grid.reveal(Rules.Place(row: Double(maya), column: Double(lab)))
    #expect(page.mark(maya, lab).waiting.draft && page.mark(maya, lab).shown.level == 3)
    let draft = try page.drawn(maya, lab)
    page.grid.menus.titleChose(.return, try page.work(lab))
    try await until {
      try await page.desk.door.readToReturn(
        page.page.classId, assessmentId: work.id,
        studentIds: [page.sheet.rows[maya].student.id]) == nil
    }
    try await page.settle()
    let given = try page.drawn(maya, lab)
    #expect(try draft.count(Look.surface) > given.count(Look.surface) + 500)
    #expect(try draft.count(Look.markWords(3)) > given.count(Look.markWords(3)) + 40)
    let (first, jas, jordan) = (try page.column("sci8a1"), try page.row("Jas"), try page.row("Jordan"))
    page.grid.reveal(Rules.Place(row: Double(jordan), column: Double(first)))
    #expect(page.mark(jordan, first).waiting.asked != nil && page.mark(jas, first).waiting.revising)
    #expect(try page.drawn(jordan, first).count(Look.markQuestion) > 15)
    #expect(try page.drawn(jordan, first).count(Look.active) > 5)
    #expect(try page.drawn(jas, first).count(Look.text2) > page.drawn(0, first).count(Look.text2) + 3)
    #expect(tip(jordan, first).hasPrefix("Asked you a question") && tip(jas, first).hasPrefix("Sent "))
    #expect(page.sheet.rows[jas].scores[first].spoken.contains("returned for revision"))
  }

  // E9: the Class Average is under every column, on two lines when it is long.
  @Test func theClassAverageIsUnderEveryColumn() async throws {
    let page = try await GridInWindow(mac)
    for (at, piece) in page.sheet.pieces.enumerated() {
      let average = try await page.desk.door.readClassAverage(page.page.classId, assessmentId: piece.assessment.id)
      #expect(page.sheet.pieces[at].columns[0].average.joined() == (average.text.isEmpty ? "—" : average.text))
    }
    let foot = page.sheet.rows.count
    page.grid.reveal(Rules.Place(row: Double(foot), column: 0))
    #expect(page.sheet.pieces[0].columns[0].average.count == 1)
    #expect(try page.drawn(foot, 0).lines == 1)
    let points = try page.column("sci8q12")
    #expect(page.sheet.pieces[points].columns[0].average == ["7.4", "/10"])
    #expect(try page.drawn(foot, points).lines == 2)
  }
}
