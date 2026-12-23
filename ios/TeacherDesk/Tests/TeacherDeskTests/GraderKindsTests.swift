import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The Grader on each kind of work but a Standard rubric and points, which GraderTests.swift has.
extension GraderTests {
  @Test("L9 L12 L13 L27 L32 T16: ticks, levels and − + by name, and nothing moves when one is picked")
  func worksAnAdvancedRubric() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, "sci8a19")
    let (row, spoken) = (try #require(grader.shown.cards.first).rowId, page.spoken)
    let level: () async throws -> Door.Level? = { try await page.saved(0, "sci8a19").levels[row] }
    try spoken.press("Explains why the design is fair")
    try await until { try await level()?.level == 4 }
    #expect(grader.focus == .card(row))
    try await page.settle()
    let before = spoken.places
    let emerging = try #require(grader.shown.cards.first?.levels.first { $0.level == 1 })
    try spoken.press(emerging.spoken)
    try await until { try await level()?.level == 1 }
    try await page.settle()
    let after = spoken.places
    for name in ["Follows the steps with help", "Data & Analysis", emerging.name] {
      #expect(before[name] == after[name] && before[name]?.isEmpty == false, "\(name)")
    }
    try page.press("+")
    try await until { try await level()?.plusMinus == 1 }
    try page.press("1")
    try await until { try await level() == nil }
    let card = try #require(grader.shown.cards.first)
    let isOpen = grader.isOpen(card)
    try spoken.press(card.checklist?.spoken ?? "")
    #expect(grader.isOpen(card) != isOpen)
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

  @Test("L44 L45 L46 L48 L49: a reading benchmark's numbers are saved as Tab leaves them, in the window that is open")
  func typesABenchmark() async throws {
    let page = try await GraderInWindow(mac, setUp: Self.benchmark)
    defer { page.close() }
    let grader = try await page.open(0, "made-reading")
    #expect(page.spoken.words.contains(Rules.GraderLabels.noGrade) && grader.shown.comment == nil)
    // The keyboard starts in the first number, and on the page for the next student.
    let today = try #require(grader.shown.benchmark?.window)
    #expect(grader.focus == .box(.number(today, .orfWrc)))
    try page.press("5")
    let first = grader.shown.cell
    try await until { grader.typed != nil }
    grader.step(\.next)
    try await until { grader.shown.cell != first }
    try await page.settle()
    #expect(grader.focus == .page && grader.typed == nil)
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

  @Test("P1 P2 P3: a pair opens as the pair, takes one mark for both, and closes on the student it was opened on")
  func gradesAPair() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let row = try #require(page.grid.shown.sheet.rows.firstIndex { $0.student.id.rawValue == "st17" })
    let grader = try await page.open(row, "sci8a21")
    #expect(grader.shown.bar.next.label == Rules.GraderLabels.next && grader.shown.statuses.isEmpty)
    let first = try #require(grader.shown.cards.first).rowId
    try page.press("2")
    try await until { try await page.saved(row, "sci8a21").levels[first]?.level == 2 }
    let other = try #require(page.grid.shown.sheet.rows.firstIndex { $0.student.id.rawValue == "st16" })
    #expect(try await page.saved(other, "sci8a21").levels[first]?.level == 2)
    try page.press("Escape")
    try await page.isClosed()
    try await until { page.grid.model.chosen == .score(try page.at(row, "sci8a21")) }
  }

  @Test("P1 P2 A16: a pair stays open when the one it was opened on keeps their own grade, which no press changes")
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
    try page.press("Escape")
    try await page.isClosed()
    try await until { page.grid.model.chosen == .score(try page.at(sam, "sci8a5")) }
  }

  @Test("T5 B14: a rubric's own six levels are drawn and picked by 1 to 6, on work that needs a category")
  func gradesOnSixLevels() async throws {
    let page = try await GraderInWindow(
      mac,
      setUp: Self.sixLevels)
    defer { page.close() }
    let grader = try await page.open(0, Self.rubric)
    #expect(page.spoken.words.contains(Rules.GraderLabels.needsCategory))
    let card = try #require(grader.shown.cards.first)
    try #require(card.levels.count == 6 && card.signs == nil)
    for level in card.levels { #expect(page.spoken.canPress(level.spoken), "\(level.spoken)") }
    try page.press("6")
    try await until { try await page.saved(0, Self.rubric).levels[card.rowId]?.level == 4 }
  }

  @Test("Work partly graded for each student says so, and takes nothing here")
  func saysWhatIsNotHere() async throws {
    let page = try await GraderInWindow(
      mac,
      setUp: """
        saveAssessments('sci8', getAssessments('sci8').map(a =>
          a.id === 'sci8a21' ? { ...a, eachStudent: ['crit_sci8_lab_inquiry'] } : a))
        """)
    defer { page.close() }
    let grader = try await page.open(0, "sci8a21")
    let was = try await page.saved(0, "sci8a21")
    #expect(page.spoken.words.contains(Rules.GraderLabels.rowsApart) && grader.shown.cards.isEmpty)
    try page.press("3", "1", "Escape")
    try await page.isClosed()
    #expect(try await page.saved(0, "sci8a21") == was)
  }

  @Test(
    "A16: a grade that takes its student off the page leaves the score it opened from chosen, or none, as on the web")
  func closesOnNobody() async throws {
    // One piece of work, so that one level leaves its student with nothing to grade.
    let work = GradebookMarksTests.work
    let page = try await GraderInWindow(mac, setUp: GradebookMarksTests.only)
    defer { page.close() }
    let model = page.grid.model
    model.show(.toGrade)
    try await until { page.grid.shown.sheet.show == .toGrade }
    let students = page.grid.shown.sheet.rows.map(\.student.id)
    let gives: (Grader) async throws -> Void = { grader in
      let student = grader.shown.cell.studentId
      for row in grader.shown.cards.map(\.rowId) {
        grader.focus = .card(row)
        try await page.settle()
        try page.press("3")
        try await until { try await page.desk.door.readMark(grader.shown.cell).levels[row]?.level == 3 }
      }
      try await until { !page.grid.shown.sheet.rows.contains { $0.student.id == student } }
    }
    var grader = try await page.open(0, work)
    grader.step(\.next)
    try await until { grader.shown.cell.studentId == students[1] }
    try await gives(grader)
    grader.close()
    try await page.isClosed()
    await model.finish()
    try await page.settle()
    #expect(page.grid.shown.sheet.rows.count == students.count - 1 && page.grid.marks.place?.row == 0)
    grader = try await page.open(0, work)
    try await gives(grader)
    grader.close()
    try await page.isClosed()
    await model.finish()
    try await page.settle()
    #expect(page.grid.shown.sheet.rows.count == students.count - 2 && page.grid.marks.place == nil)
  }

  @Test("C2: Grade This Assessment in Class Results follows the page's rows, and closes on the results, now up to date")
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
    let (was, opening) = (try #require(model.results.shown?.spread).bars.map(\.words), model.results.opening)
    try page.spoken.press(Rules.ClassResultsLabels.grade)
    try await until { page.grader?.focus == .box(.score) }
    try await page.settle()
    #expect(page.grader?.shown.cell.studentId == rows[0])
    try page.press("1", "Enter", "1", "Enter")
    try await until { page.grader?.shown.cell.studentId == rows[2] }
    try page.press("Escape")
    try await page.isClosed()
    await model.finish()
    #expect(model.results.openOn == work && model.results.opening == opening && model.chosen == nil)
    let now = try #require(model.results.shown?.spread).bars.map(\.words)
    #expect(!was.contains("2 students scored 1") && now.contains("2 students scored 1"), "\(was) \(now)")
  }

  @Test("The card with the keyboard says its name, and a checklist says whether it is open")
  func isSpoken() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, "sci8a19")
    let card = try #require(grader.shown.cards.first)
    let checklist = try #require(card.checklist).spoken
    #expect(page.spoken.hasKeyboard == [card.name])
    #expect(page.spoken.isOpen(checklist) == true)
    try page.spoken.press(checklist)
    try await page.settle()
    #expect(page.spoken.isOpen(checklist) == false && !grader.isOpen(card))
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
