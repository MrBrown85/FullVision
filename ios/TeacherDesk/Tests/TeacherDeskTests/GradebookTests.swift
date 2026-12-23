import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The Gradebook on the Mac: the page rules' sheet, read in the app's own engine, laid out and described for VoiceOver.
@MainActor
struct GradebookTests {
  let mac: OneMac

  init() throws { mac = try OneMac() }

  /// Demo Mode, with the Gradebook read for a grid 1200 points wide.
  private struct Opened {
    let desk: Desk
    let model: GradebookModel
    let shown: GridShown
  }

  private func opened(_ view: Rules.View = .scores) async throws -> Opened {
    let desk = try mac.desk()
    await desk.open()
    if desk.phase == .signIn { await desk.startDemo() }
    #expect(desk.phase == .open)
    let model = GradebookModel(desk)
    model.room = 1200
    await model.read()
    if view != .scores {
      model.view = view
      await model.read()
    }
    return Opened(desk: desk, model: model, shown: try #require(model.shown))
  }

  @Test func readsTheWholeSheetOnTheWebsOwnRules() async throws {
    let page = try await opened()
    let (desk, model, shown) = (page.desk, page.model, page.shown)
    let classId = try #require(desk.classId)
    #expect(model.choices?.order == .lastUp)
    // A1, A7: every visit has a model of its own, which opens on Scores with no search, Show or sort left over.
    model.view = .competencies
    model.search = "a"
    let next = GradebookModel(desk)
    next.room = 1200
    await next.read()
    #expect(next.choices == (try await desk.door.rules.firstChoices()))
    #expect(next.view == .scores && next.search.isEmpty)
    #expect(shown.sheet.rows.count == 27)
    #expect(shown.sheet.rows.map(\.student) == (try await desk.door.readStudents(classId, order: .lastName)))
    #expect(!shown.sheet.pieces.isEmpty)
    // One column for each assessment, and every row has a mark and what it says for each.
    #expect(shown.sheet.pieces.allSatisfy { $0.columns.count == 1 })
    #expect(shown.sheet.rows.allSatisfy { $0.marks.count == shown.sheet.pieces.count })
    let first = shown.sheet.rows[0]
    let piece = shown.sheet.pieces[0].assessment
    #expect(
      first.marks[0].shown
        == (try await desk.door.readCellShown(classId, studentId: first.student.id, assessmentId: piece.id)))
    #expect(first.scores[0].spoken.hasPrefix("\(first.student.name), \(piece.title)"))
    #expect(shown.sheet.key.map(\.name).starts(with: ["Emerging", "Developing", "Proficient", "Extending"]))
    #expect(model.empty == nil)
  }

  @Test func laysTheGridOutFromTheRulesSizes() async throws {
    let page = try await opened()
    let (model, shown) = (page.model, page.shown)
    let layout = shown.layout
    #expect(layout.row == 40)
    #expect((200...320).contains(layout.names))
    #expect((102...172).contains(layout.head))
    #expect(layout.columns.map(\.left) == layout.columns.indices.map { CGFloat($0) * 48 })
    #expect(layout.cell(2, 3) == NSRect(x: 144, y: 80, width: 48, height: 40))
    // Slanted titles lean past the last column by their height, and the Class Average is one more row.
    #expect(layout.size == NSSize(width: layout.names + layout.wide + layout.head, height: layout.head + 28 * 40))
    #expect(layout.row(at: 27 * 40 + 1) == 27)
    #expect(layout.row(at: 28 * 40 + 1) == nil)
    // A short window has shorter rows.
    model.isShort = true
    await model.fit()
    #expect(model.shown?.layout.row == 32)
  }

  @Test func showsCompetenciesWithAColumnForEachThingTheWorkIsMarkedOn() async throws {
    let page = try await opened(.competencies)
    let (_, _, shown) = (page.desk, page.model, page.shown)
    #expect(shown.layout.view == .competencies)
    #expect(shown.layout.row == 48)
    #expect(shown.layout.lean == 0)
    #expect(shown.layout.head >= 98)
    #expect(shown.sheet.pieces.contains { $0.columns.count > 1 })
    #expect(shown.sheet.pieces.flatMap(\.columns).allSatisfy { $0.row != nil })
    let columns = shown.sheet.pieces.reduce(0) { $0 + $1.columns.count }
    #expect(shown.layout.columns.count == columns)
    #expect(shown.sheet.rows.allSatisfy { $0.scores.count == columns })
    #expect(shown.layout.columns.filter(\.startsGroup).count == shown.sheet.pieces.count - 1)
  }

  @Test func searchesSortsAndSaysWhenNobodyMatches() async throws {
    let page = try await opened()
    let (model, all) = (page.model, page.shown)
    let someone = all.sheet.rows[3].student
    model.search = someone.lastName
    await model.read()
    #expect(model.sheet?.rows.contains { $0.student == someone } == true)
    #expect((model.sheet?.rows.count ?? 27) < 27)
    model.search = "zzzz"
    await model.read()
    #expect(model.empty?.wayOut == .clearSearch)
    model.search = ""
    model.sort(all.sheet.sorts.nextOverall)
    await model.read()
    #expect(model.empty == nil)
    let grades = try #require(model.sheet).rows.compactMap(\.overall.sortsBy)
    #expect(grades == grades.sorted())
  }

  @Test func movesWithTheArrowsAndLeavesAtTheEndOfARowOfScores() async throws {
    let page = try await opened()
    let (model, shown) = (page.model, page.shown)
    var left: [Bool] = []
    func press(_ key: String, shift: Bool = false) async throws {
      let before = model.place
      model.press(key, shift: shift) { left.append($0) }
      try await until { model.place != before || !left.isEmpty }
    }
    try await press("ArrowDown")
    #expect(model.place == Rules.Place(row: 0, column: 0))
    try await press("ArrowDown")
    try await press("ArrowRight")
    #expect(model.place == Rules.Place(row: 1, column: 1))
    try await press("ArrowLeft")
    try await press("ArrowLeft")
    #expect(model.place == Rules.Place(row: 1, column: Double(GridLayout.name)))
    try await press("ArrowRight")
    #expect(model.place == Rules.Place(row: 1, column: 0))
    model.chosen = shown.chosen(at: Rules.Place(row: 1, column: Double(shown.layout.columns.count - 1)))
    try await press("Tab")
    #expect(left == [false])
  }

  @Test("The slanted title at a point is the one the web finds there")
  func findsASlantedTitleAsTheWebDoes() async throws {
    let page = try await opened()
    let layout = page.shown.layout
    #expect(layout.title(at: 48 * 2 + 30, up: 20) == 2)
    let ends = layout.columns.map { Double($0.left + $0.width) }
    for up in stride(from: 0, through: layout.head, by: 23.5) {
      for x in stride(from: -10, through: layout.wide + layout.lean + 10, by: 31) + ends {
        let web = try await page.desk.door.rules.titleAt(x, up: up, ends: ends)
        #expect(layout.title(at: x, up: up) == web.map { Int($0) }, "\(x) across, \(up) up")
      }
    }
  }

  @Test func describesEveryRowAndCellForVoiceOver() async throws {
    let page = try await opened()
    let (_, model, shown) = (page.desk, page.model, page.shown)
    let grid = GridScroll(shown, model, corner: NSView())
    grid.frame = NSRect(x: 0, y: 0, width: 1200, height: 700)
    grid.cells.label = Rules.GradebookLabels.scores
    #expect(grid.cells.accessibilityRole() == .table)
    #expect(grid.cells.accessibilityLabel() == "Scores")
    let rows = try #require(grid.cells.accessibilityRows() as? [GridElement])
    #expect(rows.count == 28)
    #expect(grid.cells.accessibilityColumnCount() == shown.layout.columns.count + 1)
    let cells = try #require(rows[0].accessibilityChildren() as? [GridElement])
    #expect(
      cells.map { $0.accessibilityLabel() } == [shown.sheet.rows[0].student.name]
        + shown.sheet.rows[0].scores.map(\.spoken))
    #expect((rows[27].accessibilityChildren() as? [GridElement])?.first?.accessibilityLabel() == "Class Average")
    // A press on a cell chooses it, and the table says which is chosen.
    #expect(cells[3].accessibilityPerformPress())
    try await until { model.place == Rules.Place(row: 0, column: 2) }
    grid.show(shown, over: model.over)
    #expect((grid.cells.accessibilitySelectedCells() as? [GridElement]) == [cells[3]])
  }

  @Test func readsTheColoursTheDoorGives() throws {
    #expect(Look.given("") == nil)
    #expect(Look.given("#2e7d32") == NSColor(srgbRed: 46 / 255, green: 125 / 255, blue: 50 / 255, alpha: 1))
    #expect(Look.given("rgb(46, 125, 50)") == Look.given("#2e7d32"))
    let green = try #require(Look.given("hsl(120, 100%, 25%)"))
    #expect(abs(green.greenComponent - 0.5) < 0.01 && green.redComponent < 0.01 && green.blueComponent < 0.01)
    #expect(Look.given("var(--text-2)") != nil)
    #expect(Look.given("url(x)") == nil)
  }
}
