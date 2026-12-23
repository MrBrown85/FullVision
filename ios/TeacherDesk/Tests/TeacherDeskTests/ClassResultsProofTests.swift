import AppKit
import SwiftUI
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Class Results and the card on a Class Average, on the sample class. Each test names the lines of
/// docs/plans/class-results-parity.md it proves.
@MainActor
struct ClassResultsProofTests {
  /// A lab on a rubric, a quiz on points, and a contract that is signed or not.
  private static let (lab, quiz, contract) = ("sci8a4", "sci8q12", "sci8q4")

  private func rest(_ page: GridInWindow, on id: String) throws {
    let grid = page.grid
    let column = try page.column(id)
    grid.reveal(Rules.Place(row: Double(grid.shown.layout.rows), column: Double(column)))
    let box = grid.cells.box(grid.shown.layout.rows, column)
    grid.hover(grid.cells.convert(NSPoint(x: box.midX, y: box.midY), to: nil))
  }

  @Test("A1 A2 A3 A4 A5: pointing at an average shows how the class did, in what fits the work")
  func shows() async throws {
    let page = try await GridInWindow(OneMac())
    let cards = page.grid.averages
    try rest(page, on: Self.lab)
    try await until { cards.shown != nil }
    let card = try #require(cards.shown)
    #expect(card.average.text == "3.0" && card.average.word == "Proficient" && card.scored == "25 of 27 scored")
    #expect(card.levels.map(\.students.count) == [0, 5, 16, 4])
    #expect(card.figures.map { "\($0.name) \($0.value)" } == ["Median 3.0", "Range 2.0–4.0"])
    #expect([card.standing.missing, card.standing.excused, card.standing.late].map(\.count) == [1, 1, 1])
    try rest(page, on: Self.quiz)
    try await until { cards.shown?.figures.count == 3 }
    #expect(cards.shown?.figures.map(\.name) == ["Median", "Lowest", "Highest"])
    try rest(page, on: Self.contract)
    try await until { cards.shown?.levels.isEmpty == true }
    #expect(cards.shown?.figures.map { "\($0.name) \($0.value)" } == ["Complete 24", "Incomplete 1", "Unmarked 1"])
    page.grid.hover(nil)
    #expect(cards.shown == nil)
  }

  @Test("A6: there is no card where the results are open, or on a reading benchmark")
  func hasNone() async throws {
    let page = try await GridInWindow(OneMac())
    let column = try page.column(Self.lab)
    #expect(await page.model.averageCard(column, page.desk) != nil)
    page.model.pressAverage(column, page.desk)
    try await page.settle()
    #expect(await page.model.averageCard(column, page.desk) == nil)
    try await page.run(Self.reading)
    #expect(await page.model.averageCard(try page.column(Self.quiz), page.desk) == nil)
  }

  private static let reading = """
    saveAssessments('sci8', getAssessments('sci8').map(a => (a.id === 'sci8q12' ? { ...a, scoreMode: 'dibels' } : a)))
    """

  @Test("A7: the card is over the average, or under it with no room, and inside the window")
  func isPlaced() {
    let (size, window) = (NSSize(width: 300, height: 260), NSRect(x: 0, y: 0, width: 1000, height: 700))
    let low = CardPanel.centred(size, over: NSRect(x: 400, y: 100, width: 48, height: 40), in: window)
    #expect(low == NSPoint(x: 274, y: 146))
    let high = CardPanel.centred(size, over: NSRect(x: 0, y: 500, width: 48, height: 40), in: window)
    #expect(high.y == 500 - 6 - 260 && high.x == 8)
  }

  @Test("A1 A7 B1 B6 B7: the averages are one Tab stop; Return opens and closes, Escape closes only from there")
  func takesKeys() async throws {
    let page = try await GridInWindow(OneMac())
    let (grid, results) = (page.grid, page.model.results)
    let window = try #require(grid.window)
    let column = grid.shown.layout.columns.count - 2
    let plain = try page.drawn(grid.shown.layout.rows, column)
    try await page.press("Tab")
    #expect(window.firstResponder === grid.cells)
    try await page.press("End", "ArrowLeft")
    #expect(grid.marks.average == column)
    try await until { grid.averages.shown != nil }
    try await page.press("Escape")
    #expect(grid.averages.shown == nil)
    try await page.press("Enter")
    #expect(results.openOn == page.sheet.pieces[grid.shown.layout.columns[column].piece].assessment.id)
    grid.markAverage(nil)
    #expect(try page.drawn(grid.shown.layout.rows, column).count(Look.active) > plain.count(Look.active))
    // From a score, Escape is the grid's own.
    try await page.press("Tab", shift: true)
    #expect(window.firstResponder === grid)
    try await page.press("Escape")
    #expect(results.openOn != nil)
    try await page.press("Tab", "Enter")
    #expect(results.openOn == nil)
    try await page.press(" ")
    #expect(results.openOn != nil)
    try await page.press("Escape")
    #expect(results.openOn == nil && window.firstResponder === grid.cells)
    // Opened from the title's menu, any average of the work puts them away too.
    let work = try #require(grid.shown.work(under: column))
    _ = await page.model.choose(.results, on: work, page.desk)
    #expect(results.openOn == work.assessmentId)
    try await page.press("Enter")
    #expect(results.openOn == nil)
  }

  @Test("B1 B5 B9: a click opens it beside the grid, its title has the keyboard, and Escape or another class closes it")
  func opensBeside() async throws {
    let one = try OneClassChanged()
    let mac = try OneMac()
    one.serve(mac, others: [one.another(2, "Science 8 Block B")])
    let page = try await GradebookWindow(try await mac.signedIn())
    defer { page.close() }
    try await until { page.sheet?.pieces.isEmpty == false }
    let grid = try #require(page.grid)
    let window = try #require(grid.window)
    let row = grid.shown.layout.rows
    grid.reveal(Rules.Place(row: Double(row), column: 0))
    let box = grid.cells.box(row, 0)
    try page.click(grid.cells.convert(NSPoint(x: box.midX, y: box.midY), to: nil))
    try await until { grid.marks.openOn != nil }
    try await until { window.firstResponder !== grid.cells && window.firstResponder !== window }
    // How it slides is SwiftUI's, and waits for a display that is on: not measured here.
    try await until {
      try page.press("\u{1B}", code: 53)
      return grid.marks.openOn == nil
    }
    try await until { window.firstResponder === grid.cells }
    grid.pressAverage(0)
    try await until { grid.marks.openOn != nil }
    await page.desk.openClass(try #require(page.desk.classes.last { $0.id != page.desk.classId }?.id))
    try await until { page.grid.map { $0 !== grid && $0.marks.openOn == nil } == true }
  }

  @Test("B2, Gradebook G5: View Class Results is first in a title's menu, with the average, and opens it")
  func opensFromMenu() async throws {
    let page = try await GridInWindow(OneMac())
    let column = try page.column(Self.lab)
    let work = try #require(page.model.shown?.work(under: column))
    let asked = await page.model.titleMenu(work, page.desk)
    let line = try #require(asked.groups.first?.first)
    #expect(line.name == "View Class Results" && line.hint == "Avg 3.0")
    _ = await page.model.choose(.results, on: work, page.desk)
    #expect(page.model.results.openOn?.rawValue == Self.lab)
  }

  @Test("B3: it opens beside the page, which narrows for it and widens again")
  func narrowsThePage() async throws {
    let desk = try OneMac().desk()
    await desk.open()
    await desk.startDemo()
    let page = try await GradebookWindow(desk)
    defer { page.close() }
    try await until { page.sheet?.rows.count == 27 }
    let grid = try #require(page.grid)
    let (whole, column) = (grid.frame.width, try #require(grid.column(of: Self.lab)))
    grid.reveal(row: grid.shown.layout.rows, column: column)
    grid.pressAverage(column)
    try await until { grid.frame.width <= whole - 380 }
    // The column they are for stays in view, though the page has lost its place.
    try await until { grid.cells.visibleRect.contains(grid.cells.box(grid.shown.layout.rows, column)) }
    // What is right of the toolbar goes with it.
    try await until { page.buttonsInBar.last.map { $0.maxX < 1440 - 380 } ?? false }
    grid.pressAverage(column)
    try await until { grid.frame.width == whole }
  }

  // With no lit screen a slide never gets past its start, so there this one passes only if there is no slide.
  @Test("B4: under Reduce Motion it does not slide: the page is narrow at once, and what it says is there")
  func opensWithoutSliding() async throws {
    let desk = try OneMac().desk()
    await desk.open()
    await desk.startDemo()
    desk.place = .page(.gradebook)
    let page = SpokenWindow(DeskWindow(desk: desk).environment(\._accessibilityReduceMotion, true))
    defer { page.close() }
    let grid = { page.window.contentView?.all(GridScroll.self).first }
    try await until { grid()?.shown.sheet.rows.count == 27 }
    let whole = try #require(grid()).frame.width
    for _ in 1...2 {
      try #require(grid()).pressAverage(3)
      try await until { grid().map { $0.frame.width <= whole - 380 } == true && page.canPress("Close Class Results") }
      try #require(grid()).pressAverage(3)
      try await until { grid()?.frame.width == whole }
    }
  }

  @Test("C1 C3 C4 C5 C6 C7 C9: the top says what the work is and how it went")
  func saysHowItWent() async throws {
    let page = try await GridInWindow(OneMac())
    func open(_ id: String) async throws -> Rules.ResultsShown {
      page.model.pressAverage(try page.column(id), page.desk)
      try await page.settle()
      return try #require(page.model.results.shown)
    }
    let lab = try await open(Self.lab)
    #expect(lab.title == "KMT & States of Matter Lab" && lab.about.hasPrefix("Labs & Investigations · Due "))
    #expect(
      lab.figures.map { "\($0.name) \($0.text)" }
        == ["Class Average 3.0", "Median 3.0", "Range 2.0–4.0", "Scored 25 of 27"])
    #expect(lab.levels.map(\.students.count) == [0, 5, 16, 4] && lab.standing?.missing.count == 1)
    #expect(lab.trend?.label == "Earlier in Labs & Investigations" && lab.trend?.points.last?.day == "This One")
    #expect(lab.prints == "Print Rubrics")
    let quiz = try await open(Self.quiz)
    #expect(quiz.prints == "Print Scores")
    #expect(quiz.figures.first.map { $0.text + $0.more } == "7.4/10 · 74%" && quiz.lead == "27 of 27 Scored")
    let contract = try await open(Self.contract)
    #expect(contract.completionWords == "24 Complete, 1 Incomplete, 1 Unmarked, 1 Missing, 0 Excused")
    #expect(contract.rows == nil && contract.spread == nil)
  }

  @Test("D1 D2 D3 F1 F4: a count lists its students, the same again brings Below Proficient back, and the way holds")
  func listsThem() async throws {
    let page = try await GridInWindow(OneMac())
    let results = page.model.results
    page.model.pressAverage(try page.column(Self.lab), page.desk)
    try await page.settle()
    #expect(results.shown?.lists.map(\.title) == ["Below Proficient", "Missing"])
    let cell = try #require(results.shown?.rows?.rows.last?.cells.first { $0.words == "5 Developing on Communication" })
    results.pick(cell.key, page.desk)
    try await until { results.shown?.lists.first?.title == "Developing on Communication" }
    #expect(results.shown?.lists.first?.students.count == 5)
    results.pick(cell.key, page.desk)
    try await until { results.shown?.lists.first?.title == "Below Proficient" }
    results.look(Rules.ResultsLook(by: .competency, chart: .bars), page.desk)
    try await until { results.shown?.rows?.name == "by Competency" }
    results.close()
    page.model.pressAverage(try page.column(Self.lab), page.desk)
    try await page.settle()
    #expect(results.shown?.look.by == .competency)
  }

  @Test("E1 E2 E3 B8 B9: Score Spread's parts list their students; a score changes them at once, and the pick stays")
  func keepsUp() async throws {
    let page = try await GridInWindow(OneMac())
    let (results, column) = (page.model.results, try page.column(Self.quiz))
    page.model.pressAverage(column, page.desk)
    try await page.settle()
    let spread = try #require(results.shown?.spread)
    #expect(
      spread.median.words == "Median 8" && spread.dots.count == 27 && spread.slices.map(\.count) == [1, 11, 11, 4])
    #expect(results.shown?.lists.first?.students.first?.student.name == "Raj Venkatesh")
    let bar = try #require(spread.bars.first { $0.words == "11 students scored 8" })
    results.pick(bar.key, page.desk)
    try await until { results.shown?.lists.first?.students.count == 11 }
    try await page.click(try page.row("Raj"), column)
    try await page.press("8", "Enter")
    #expect(results.shown?.lists.first?.students.count == 12 && results.shown?.picked == bar.key)
    try await page.run("saveAssessments('sci8', getAssessments('sci8').filter(a => a.id !== 'sci8q12'))")
    #expect(results.openOn == nil)
  }
}
