import AppKit
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// What a press lands on, at the edges of each part of the grid.
@MainActor @Suite(.inTime)
struct GridHitTests {
  let mac: OneMac
  init() throws { mac = try OneMac() }

  /// A point in one part of the grid, as a press gives it: by the window.
  private func at(_ x: CGFloat, _ y: CGFloat, in part: NSView) -> NSPoint { part.convert(NSPoint(x: x, y: y), to: nil) }

  private func scroll(_ grid: GridScroll, to origin: NSPoint) {
    grid.contentView.scroll(to: origin)
    grid.reflectScrolledClipView(grid.contentView)
  }

  /// Scrolls to the end of the sheet, down and across.
  private func scrollToEnd(_ grid: GridScroll) {
    let (sheet, room) = (grid.cells.frame.size, grid.contentView.bounds.size)
    scroll(grid, to: NSPoint(x: max(0, sheet.width - room.width), y: max(0, sheet.height - room.height)))
  }

  @Test(arguments: [Rules.View.scores, .competencies])
  func aScoreIsItsOwnFromEdgeToEdge(_ view: Rules.View) async throws {
    let grid = try await GridInWindow(mac, view).grid
    let (layout, cells) = (grid.shown.layout, grid.cells)
    let (row, column) = (layout.rows - 1, layout.columns.count - 1)
    let (one, two) = (cells.box(0, 0), cells.box(0, 1))
    #expect(grid.hit(at(one.midX, one.midY, in: cells)) == .score(row: 0, column: 0))
    #expect(grid.hit(at(two.minX - 1, two.midY, in: cells)) == .score(row: 0, column: 0))
    #expect(grid.hit(at(two.minX, two.midY, in: cells)) == .score(row: 0, column: 1))
    scrollToEnd(grid)
    let (last, average) = (cells.box(row, column), cells.box(layout.rows, column))
    #expect(grid.hit(at(last.midX, last.midY, in: cells)) == .score(row: row, column: column))
    // Class Average is the row after the last student's.
    #expect(grid.hit(at(average.midX, average.midY, in: cells)) == .score(row: layout.rows, column: column))
    #expect(grid.hit(at(average.midX, average.maxY + 1, in: cells)) == .nothing)
    #expect(grid.hit(at(last.maxX + 1, last.midY, in: cells)) == .nothing)
  }

  /// Fault: `hit` does not ask the averages first.
  @Test("A press on the Class Averages, over a student scrolled under them, is never on that student")
  func theAveragesHideTheStudentUnderThem() async throws {
    let page = try await GridInWindow(mac)
    let (grid, layout, cells) = (page.grid, page.grid.shown.layout, page.grid.cells)
    let average = cells.box(layout.rows, 0)
    let under = try #require(layout.row(at: average.midY - layout.head))
    try #require(under < layout.rows)
    try await page.choose(0, 0)
    let before = page.model.chosen
    try await page.click(at: NSPoint(x: 20, y: average.midY - layout.head), in: grid.people)
    #expect(page.model.chosen == before && page.model.grading == nil)
    try await page.click(at: NSPoint(x: average.midX, y: average.midY), in: cells)
    #expect(page.model.chosen == before && page.model.grading == nil)
    #expect(page.model.results.openOn == grid.shown.sheet.pieces[layout.columns[0].piece].assessment.id)
  }
}
