import AppKit
import SwiftUI
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Class Results and the card on a Class Average, on the sample class. Each test names the lines of
/// docs/plans/class-results-parity.md it proves.
@MainActor @Suite(.inTime)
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
    try rest(page, on: Self.contract)
    try await until { cards.shown?.levels.isEmpty == true }
    #expect(cards.shown?.figures.map { "\($0.name) \($0.value)" } == ["Complete 24", "Incomplete 1", "Unmarked 1"])
  }

  @Test("C4 C5 C6 C7: the top says what the work is and how it went")
  func saysHowItWent() async throws {
    let page = try await GridInWindow(OneMac())
    func open(_ id: String) async throws -> Rules.ResultsShown {
      page.model.pressAverage(try page.column(id))
      try await page.settle()
      return try #require(page.model.results.shown)
    }
    let lab = try await open(Self.lab)
    #expect(
      lab.figures.map { "\($0.name) \($0.text)" }
        == ["Class Average 3.0", "Median 3.0", "Range 2.0–4.0", "Scored 25 of 27"])
    #expect(lab.levels.map(\.students.count) == [0, 5, 16, 4] && lab.standing?.missing.count == 1)
    let quiz = try await open(Self.quiz)
    #expect(quiz.figures.first.map { $0.text + $0.more } == "7.4/10 · 74%" && quiz.lead == "27 of 27 Scored")
    let contract = try await open(Self.contract)
    #expect(contract.completionWords == "24 Complete, 1 Incomplete, 1 Unmarked, 1 Missing, 0 Excused")
  }

  @Test("D1 D3 F1 F4: a count lists its students, the same again brings Below Proficient back")
  func listsThem() async throws {
    let page = try await GridInWindow(OneMac())
    let results = page.model.results
    page.model.pressAverage(try page.column(Self.lab))
    try await page.settle()
    #expect(results.shown?.lists.map(\.title) == ["Below Proficient", "Missing"])
    let cell = try #require(results.shown?.rows?.rows.last?.cells.first { $0.words == "5 Developing on Communication" })
    results.pick(cell.key)
    try await until { results.shown?.lists.first?.title == "Developing on Communication" }
    #expect(results.shown?.lists.first?.students.count == 5)
    results.pick(cell.key)
    try await until { results.shown?.lists.first?.title == "Below Proficient" }
  }

  @Test("E1 E2 E3 B8: Score Spread's parts list their students; a score changes them at once, and the pick stays")
  func keepsUp() async throws {
    let page = try await GridInWindow(OneMac())
    let (results, column) = (page.model.results, try page.column(Self.quiz))
    page.model.pressAverage(column)
    try await page.settle()
    let spread = try #require(results.shown?.spread)
    #expect(
      spread.median.words == "Median 8" && spread.dots.count == 27 && spread.slices.map(\.count) == [1, 11, 11, 4])
    #expect(results.shown?.lists.first?.students.first?.student.name == "Raj Venkatesh")
    let bar = try #require(spread.bars.first { $0.words == "11 students scored 8" })
    results.pick(bar.key)
    try await until { results.shown?.lists.first?.students.count == 11 }
    try await page.choose(try page.row("Raj"), column)
    try await page.press("8", "Enter")
    #expect(results.shown?.lists.first?.students.count == 12 && results.shown?.picked == bar.key)
  }
}
