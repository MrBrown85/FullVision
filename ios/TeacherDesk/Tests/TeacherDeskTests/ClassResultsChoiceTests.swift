import AppKit
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// D2 of docs/plans/class-results-parity.md: how long by Rubric or by Competency holds, and with it Bars, Donut or
/// Dots. In the app's own window, where leaving the page or the class is what a teacher does.
@MainActor
struct ClassResultsChoiceTests {
  /// A lab on a rubric that has competencies too, and a quiz on points.
  private static let (lab, quiz) = ("sci8a4", "sci8q12")

  private func open() async throws -> GradebookWindow {
    let desk = try OneMac().desk()
    await desk.open()
    await desk.startDemo()
    // Its work has the same ids as the first class's, so only the class can tell them apart.
    _ = try await desk.door.engine.call(ClassResultsFollowUpTests.twoClasses)
    let page = try await GradebookWindow(desk)
    try await until { page.sheet?.rows.count == 27 }
    return page
  }

  /// Presses the work's Class Average, and gives back how its results are looked at.
  private func look(at id: String, _ page: GradebookWindow) async throws -> Rules.ResultsLook {
    let (grid, sheet) = (try #require(page.grid), try #require(page.sheet))
    let columns = sheet.pieces.flatMap { piece in piece.columns.map { _ in piece.assessment.id.rawValue } }
    let results = grid.model.results
    let before = results.opening
    grid.model.pressAverage(try #require(columns.firstIndex(of: id)))
    try await until { results.opening > before && results.openOn?.rawValue == id }
    return try #require(results.shown?.look)
  }

  private func choose(_ look: Rules.ResultsLook, _ page: GradebookWindow) async throws {
    let results = try #require(page.grid).model.results
    results.look(look)
    try await until { results.shown?.look == look }
  }

  @Test("D2: the choice is there when the same work's results are opened again", arguments: ["sci8a4", "sci8q12"])
  func holdsForTheSameWork(_ id: String) async throws {
    let page = try await open()
    defer { page.close() }
    let first = try await look(at: id, page)
    let chosen = Rules.ResultsLook(by: .competency, chart: .donut)
    #expect(first.by != chosen.by && first.chart != chosen.chart)
    try await choose(chosen, page)
    try #require(page.grid).model.results.close()
    #expect(try await look(at: id, page) == chosen)
  }

  @Test("D2: other work starts fresh, and so does the first when it is opened after it")
  func startsFreshOnOtherWork() async throws {
    let page = try await open()
    defer { page.close() }
    let (lab, quiz) = (try await look(at: Self.lab, page), try await look(at: Self.quiz, page))
    try await choose(Rules.ResultsLook(by: .competency, chart: .dots), page)
    #expect(try await look(at: Self.lab, page) == lab)
    #expect(try await look(at: Self.quiz, page) == quiz)
  }

  @Test("D2: another class starts fresh, and so does the Gradebook once it has been left", arguments: [true, false])
  func startsFreshOnceLeft(_ isForAnotherClass: Bool) async throws {
    let page = try await open()
    defer { page.close() }
    let first = try await look(at: Self.lab, page)
    try await choose(Rules.ResultsLook(by: .competency, chart: .dots), page)
    let left = try #require(page.grid).model
    if isForAnotherClass {
      try await until { page.desk.classes.count == 2 }
      let other = try #require(page.desk.classes.first { $0.id != page.desk.classId })
      await page.desk.openClass(other.id)
      try await until { page.desk.classId == other.id }
    } else {
      page.desk.place = .page(.reporting)
      try await until { page.grid == nil }
      page.desk.place = .page(.gradebook)
    }
    try await until { page.grid.map { $0.model !== left } == true && page.sheet?.rows.count == 27 }
    #expect(try await look(at: Self.lab, page) == first)
  }
}
