import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The Grader on each kind of work but a Standard rubric and points, which GraderTests.swift has.
extension GraderTests {
  @Test("L9 L12 L13 L27 T16: ticks, levels and + are saved, picked by name")
  func worksAnAdvancedRubric() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, "sci8a19")
    let (row, spoken) = (try #require(grader.shown.cards.first).rowId, page.spoken)
    let level: () async throws -> Door.Level? = { try await page.saved(0, "sci8a19").levels[row] }
    try spoken.press("Explains why the design is fair")
    try await until { try await level()?.level == 4 }
    try await page.settle()
    let emerging = try #require(grader.shown.cards.first?.levels.first { $0.level == 1 })
    try spoken.press(emerging.spoken)
    try await until { try await level()?.level == 1 }
    try await page.settle()
    try page.press("+")
    try await until { try await level()?.plusMinus == 1 }
    try page.press("1")
    try await until { try await level() == nil }
  }

  @Test("L25 M6 A19: Complete goes on by a press, and the same one again takes it off")
  func marksComplete() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    try await page.open(0, "sci8a13")
    try page.spoken.press(Rules.GraderLabels.incomplete)
    try await until { try await page.saved(0, "sci8a13").complete == false }
    try await page.settle()
    try page.spoken.press(Rules.GraderLabels.incomplete)
    try await until { try await page.saved(0, "sci8a13").complete == nil }
  }

  @Test("L44 L46 L48: a reading benchmark's numbers are saved as Tab leaves them, in the window that is open")
  func typesABenchmark() async throws {
    let page = try await GraderInWindow(mac, setUp: Self.benchmark)
    defer { page.close() }
    let grader = try await page.open(0, "made-reading")
    try page.press("5")
    let first = grader.shown.cell
    try await until { grader.typed != nil }
    grader.step(\.next)
    try await until { grader.shown.cell != first }
    try await page.settle()
    grader.step(\.previous)
    try await until { grader.shown.cell == first }
    #expect(grader.shown.benchmark?.measures.first?.boxes.first?.text == "5")
    let window = try #require(grader.shown.benchmark?.windows.first { !$0.isPicked })
    grader.pick(window.key)
    try await until { grader.shown.benchmark?.window == window.key }
    grader.focus = .box(.number(window.key, .orfWrc))
    try await page.settle()
    try page.press("9", "7", "Tab", "3", "Tab")
    try await until { grader.shown.benchmark?.measures.first?.boxes.map(\.text) == ["97", "3"] }
    #expect(grader.shown.benchmark?.measures.first?.figures.first?.text == "97%")
  }

  @Test("P1 P2: a pair takes one mark for both")
  func gradesAPair() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let row = try #require(page.grid.shown.sheet.rows.firstIndex { $0.student.id.rawValue == "st17" })
    let grader = try await page.open(row, "sci8a21")
    let first = try #require(grader.shown.cards.first).rowId
    try page.press("2")
    try await until { try await page.saved(row, "sci8a21").levels[first]?.level == 2 }
    let other = try #require(page.grid.shown.sheet.rows.firstIndex { $0.student.id.rawValue == "st16" })
    #expect(try await page.saved(other, "sci8a21").levels[first]?.level == 2)
  }

  @Test("P1 P2: a pair stays open when the one it was opened on keeps their own grade, which no press changes")
  func staysOnAPair() async throws {
    let page = try await GraderInWindow(
      mac,
      setUp: """
        saveScores('sci8', { ...getScores('sci8'),
          st3: getScores('sci8').st3.filter(s => s.assessmentId !== 'sci8a5') }),
        saveAssessments('sci8', getAssessments('sci8').map(a =>
          a.id === 'sci8a5' ? { ...a, collaboration: 'pair', pairs: [['st3', 'st4']] } : a))
        """)
    defer { page.close() }
    let rows = page.grid.shown.sheet.rows.map(\.student.id.rawValue)
    let (sam, liam) = (try #require(rows.firstIndex(of: "st3")), try #require(rows.firstIndex(of: "st4")))
    let own = try await page.saved(liam, "sci8a5").levels
    let grader = try await page.open(liam, "sci8a5")
    let name = grader.shown.bar.name
    let cards = grader.shown.cards.map(\.rowId)
    try page.press("1", "ArrowDown", "1")
    try await until { try await page.saved(sam, "sci8a5").levels[cards[1]]?.level == 1 }
    #expect(try await page.saved(sam, "sci8a5").levels[cards[0]]?.level == 1)
    #expect(try await page.saved(liam, "sci8a5").levels == own && !own.isEmpty && grader.shown.bar.name == name)
  }

  @Test("T5: a rubric's own six levels are picked by 1 to 6")
  func gradesOnSixLevels() async throws {
    let page = try await GraderInWindow(
      mac,
      setUp: Self.sixLevels)
    defer { page.close() }
    let grader = try await page.open(0, Self.rubric)
    let card = try #require(grader.shown.cards.first)
    try #require(card.levels.count == 6 && card.signs == nil)
    try page.press("6")
    try await until { try await page.saved(0, Self.rubric).levels[card.rowId]?.level == 4 }
  }

  @Test("C2 A9: Grade This Assessment in Class Results follows the page's rows, and closes on them up to date")
  func gradesFromResults() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let model = page.grid.model
    model.sort(.lastDown)
    try await until { page.grid.shown.sheet.rows.last?.student.id.rawValue == "st1" }
    let rows = page.grid.shown.sheet.rows.map(\.student.id)
    let work = try page.at(0, Self.points).cell.assessmentId
    let column = try #require(page.grid.shown.place(of: .score(page.at(0, Self.points)))).column
    model.pressAverage(Int(column))
    try await until { model.results.openOn == work && page.spoken.canPress(Rules.ClassResultsLabels.grade) }
    let was = try #require(model.results.shown?.spread).bars.map(\.words)
    try page.spoken.press(Rules.ClassResultsLabels.grade)
    try await until { page.grader?.focus == .box(.score) }
    try await page.settle()
    #expect(page.grader?.shown.cell.studentId == rows[0])
    try page.press("1", "Enter", "1", "Enter")
    try await until { page.grader?.shown.cell.studentId == rows[2] }
    try page.press("Escape")
    try await page.isClosed()
    await model.finish()
    let now = try #require(model.results.shown?.spread).bars.map(\.words)
    #expect(!was.contains("2 students scored 1") && now.contains("2 students scored 1"), "\(was) \(now)")
  }

  static let sixLevels = """
    saveRubrics('sci8', getRubrics('sci8').map(r => r.id === 'rub_sci8_research'
      ? { ...r, style: 'advanced', scale: RubricScale.BC_SIX } : r)),
    saveAssessments('sci8', getAssessments('sci8').map(a => a.id === 'sci8a3' ? { ...a, categoryId: null } : a))
    """

  static let benchmark = """
    saveAssessments('sci8', [...getAssessments('sci8'), { id: 'made-reading', title: 'Benchmark', tagIds: [],
      date: '2026-03-01', type: 'summative', scoreMode: 'dibels', evidenceType: 'dibels' }])
    """
}
