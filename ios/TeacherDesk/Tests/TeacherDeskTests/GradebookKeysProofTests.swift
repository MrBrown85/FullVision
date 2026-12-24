import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The menus of Scores in Competencies, and Tab at the ends of a row, in the Mac's Gradebook, line by line
/// (docs/plans/gradebook-parity.md, H16, H17 and K9).
@MainActor
struct GradebookKeysProofTests {
  let mac: OneMac
  init() throws { mac = try OneMac() }

  private func place(_ row: Int, _ column: Int) -> Rules.Place {
    Rules.Place(row: Double(row), column: Double(column))
  }

  // H16: a right-click, or a click with Control, on a score opens the menu it has in Scores, and its lines do the same.
  @Test func aScoreHasTheMenuOfScores() async throws {
    let page = try await GridInWindow(mac, .competencies)
    let (column, menu) = (try page.column("sci8-quiz-growth-explain"), page.grid.menus.cell)
    let at = place(2, column)
    page.model.choose(at)
    try await page.press("3")
    var asked: [ScoreAt] = []
    var names: [String] = []
    var lit: [Int?] = []
    // One of Apple's menus would hold the test up, so its lines are read and it is not opened.
    page.grid.menus.cell = { [grid = page.grid] score in
      asked.append(score)
      names = await menu(score).groups.joined().map(\.name)
      lit = [grid.marks.hoverRow, grid.marks.hoverColumn]
      return MenuAsked()
    }
    page.grid.reveal(at)
    let box = page.grid.cells.box(2, column)
    for (count, control) in [(1, false), (2, true)] {
      page.model.choose(place(0, column))
      try page.menuClick(at: NSPoint(x: box.midX, y: box.midY), in: page.grid.cells, control: control)
      try await until { asked.count == count && !page.grid.isMenuOpen }
      try await page.settle()
      #expect(asked.last == (try page.score(at)) && page.model.place == at && lit == [2, column])
    }
    #expect(names == ["Edit Score", "Clear Score", "Mark Missing", "Excuse", "Mark Late", "Add Observation"])
    // A screen reader opens it too.
    let spoken = page.grid.cells.accessibilityCell(forColumn: column + 1, row: 2) as? GridElement
    #expect(spoken?.accessibilityPerformShowMenu() == true)
    try await until { asked.count == 3 }
    func choose(_ action: Rules.CellAction, at place: Rules.Place) async throws {
      page.grid.menus.cellChose(action, try page.score(place))
      try await page.settle()
    }
    func text() -> String? { page.sheet.rows[2].scores[column].level?.text }
    try await choose(.missing, at: at)
    #expect(page.mark(2, column).shown.text == "M")
    try await choose(.missing, at: at)
    #expect(text() == "3")
    // Edit Score says what to press on a level, and opens the box on points.
    try await choose(.edit, at: at)
    #expect(page.model.said?.words == "Type a level from 1 to 4." && page.model.box == nil)
    try await choose(.clear, at: at)
    #expect(page.mark(2, column).shown.kind == .none)
    page.model.takeBack()
    try await page.settle()
    #expect(text() == "3")
    let points = place(0, try page.column("sci8q12"))
    try await choose(.edit, at: points)
    #expect(page.model.boxPlace == points && page.grid.field?.text.stringValue == "8")
  }

  // H17: a right-click, or a click with Control, on a title, a code or the Return button opens the menu a title has in
  // Scores, for that work, with its column lit.
  @Test func aHeadingHasTheMenuOfATitle() async throws {
    let page = try await GridInWindow(mac, .competencies)
    let (layout, menu) = (page.page.shown.layout, page.grid.menus.title)
    var asked: [Rules.Work] = []
    var names: [String] = []
    var lit: Int?
    page.grid.menus.title = { [grid = page.grid] work in
      asked.append(work)
      names = await menu(work).groups.joined().map(\.name)
      lit = grid.marks.hoverColumn
      return MenuAsked()
    }
    let code = try page.column("sci8-quiz-growth-explain") + 1
    let x = layout.columns[code].left + layout.columns[code].width / 2
    func open(_ point: NSPoint, control: Bool = false) async throws {
      let count = asked.count + 1
      try page.menuClick(at: point, in: page.grid.heads, control: control)
      try await until { asked.count == count && !page.grid.isMenuOpen }
    }
    for (y, control) in [(12, false), (layout.head - 12, false), (layout.head - 12, true)] {
      try await open(NSPoint(x: x, y: y), control: control)
      #expect(asked.last == (try page.work(code)) && lit == code)
      #expect(
        names.prefix(5)
          == [
            "Grade This Assessment", "View Class Results", "Edit Assessment Details", "Print Rubrics",
            "Mark Blank Cells Missing",
          ])
    }
    let blanks = page.sheet.rows.count { $0.marks[layout.columns[code].piece].shown.kind == .none }
    page.grid.menus.titleChose(.missing, try page.work(code))
    try await until { page.model.told != nil }
    try await page.settle()
    #expect(blanks > 0 && page.sheet.rows.allSatisfy { $0.marks[layout.columns[code].piece].shown.kind != .none })
    page.model.takeBack()
    try await page.settle()
    #expect(page.sheet.rows.count { $0.marks[layout.columns[code].piece].shown.kind == .none } == blanks)
    let waiting = try #require(page.sheet.pieces.firstIndex { !$0.returns.isEmpty })
    let button = try #require(GridHeadings.returnBox(page.page.shown, at: waiting))
    page.grid.reveal(place(0, try #require(layout.column(at: button.midX))))
    try await open(NSPoint(x: button.midX, y: button.midY))
    #expect(names.first == "Return 2 Graded" && page.model.asked == nil)
  }

  // K9: Tab past the last score of a row, and Shift-Tab before its first, take the keyboard out of the grid, in both
  // views, and the cell stays chosen. In Competencies → goes on to the next row.
  @Test(arguments: [Rules.View.scores, .competencies])
  func tabAtEitherEndOfARowLeavesTheGrid(_ view: Rules.View) async throws {
    let page = try await GradebookWindow(try await GradebookOpened.open(mac).desk)
    defer { page.close() }
    try await until { page.grid != nil }
    page.show(view)
    try await until { page.grid?.shown.layout.isScores == (view == .scores) }
    let grid = try #require(page.grid)
    let last = grid.shown.layout.columns.count - 1
    // Tab may go on to the search box.
    try await page.goToSearch()
    for (column, inside, shift) in [(last, last - 1, false), (0, 1, true)] {
      grid.window?.makeFirstResponder(grid)
      grid.choose(Rules.Place(row: 1, column: Double(inside)))
      try await until { grid.marks.place?.column == Double(inside) }
      try page.press(shift ? "\u{19}" : "\t", code: 48, shift: shift)
      try await until { grid.marks.place?.column == Double(column) && !grid.isBusy }
      #expect(grid.window?.firstResponder === grid)
      try page.press(shift ? "\u{19}" : "\t", code: 48, shift: shift)
      try await until { grid.window?.firstResponder !== grid }
      #expect(grid.marks.place == Rules.Place(row: 1, column: Double(column)))
    }
    guard view == .competencies else { return }
    grid.window?.makeFirstResponder(grid)
    grid.choose(Rules.Place(row: 1, column: Double(last)))
    try await until { grid.marks.place?.column == Double(last) }
    try page.press("\u{F703}", code: 124)
    try await until { grid.marks.place == Rules.Place(row: 2, column: 0) }
  }
}
