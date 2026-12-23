import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// What a press lands on, at the edges of each part of the grid.
@MainActor
struct GridHitTests {
  let mac: OneMac
  init() throws { mac = try OneMac() }

  /// A point in one part of the grid, as a press gives it: by the window.
  private func at(_ x: CGFloat, _ y: CGFloat, in part: NSView) -> NSPoint { part.convert(NSPoint(x: x, y: y), to: nil) }

  /// A row's middle, among the names or under the headings.
  private func middle(_ row: Int, _ grid: GridScroll) -> CGFloat { (CGFloat(row) + 0.5) * grid.shown.layout.row }

  private func scroll(_ grid: GridScroll, to origin: NSPoint) {
    grid.contentView.scroll(to: origin)
    grid.reflectScrolledClipView(grid.contentView)
  }

  /// Scrolls to the end of the sheet, down and across.
  private func scrollToEnd(_ grid: GridScroll) {
    let (sheet, room) = (grid.cells.frame.size, grid.contentView.bounds.size)
    scroll(grid, to: NSPoint(x: max(0, sheet.width - room.width), y: max(0, sheet.height - room.height)))
  }

  @Test func aNameIsItsWordsTheRestOfItsRowOrNothingUnderTheLast() async throws {
    let grid = try await GridInWindow(mac).grid
    let (layout, people) = (grid.shown.layout, grid.people)
    #expect(grid.hit(at(20, middle(0, grid), in: people)) == .name(row: 0, isOnName: true))
    #expect(grid.hit(at(layout.names - 3, middle(0, grid), in: people)) == .name(row: 0, isOnName: false))
    // The first score starts where the names end.
    #expect(grid.hit(at(layout.names, middle(0, grid), in: people)) == .score(row: 0, column: 0))
    scrollToEnd(grid)
    let last = layout.rows - 1
    #expect(grid.hit(at(20, middle(last, grid), in: people)) == .name(row: last, isOnName: true))
    #expect(grid.hit(at(20, CGFloat(layout.rows) * layout.row - 1, in: people)) == .name(row: last, isOnName: true))
    // Class Average, under them, is no one's name.
    #expect(grid.hit(at(20, CGFloat(layout.rows) * layout.row, in: people)) == .nothing)
    #expect(grid.hit(at(20, middle(layout.rows, grid), in: people)) == .nothing)
  }

  @Test func inCompetenciesAHeadingIsItsReturnButtonOrItself() async throws {
    let grid = try await GridInWindow(mac, .competencies).grid
    let (shown, layout, heads) = (grid.shown, grid.shown.layout, grid.heads)
    let waiting = try #require(shown.sheet.pieces.firstIndex { !$0.returns.isEmpty })
    let button = try #require(GridHeadings.returnBox(shown, at: waiting))
    grid.reveal(row: nil, column: try #require(layout.column(at: button.midX)))
    let column = try #require(layout.column(at: button.midX))
    #expect(grid.hit(at(button.midX, button.midY, in: heads)) == .returns(piece: waiting, column: column))
    // One point off it, on each side.
    let beside = try #require(layout.column(at: button.minX - 1))
    #expect(grid.hit(at(button.minX - 1, button.midY, in: heads)) == .heading(column: beside))
    #expect(grid.hit(at(button.midX, button.minY - 1, in: heads)) == .heading(column: column))
    #expect(grid.hit(at(button.midX, button.maxY + 1, in: heads)) == .heading(column: column))
    // The same place on work with nothing to return.
    let other = try #require(shown.sheet.pieces.firstIndex { $0.returns.isEmpty })
    let its = shown.box(of: .title(other))
    let under = try #require(layout.column(at: its.midX))
    grid.reveal(row: nil, column: under)
    #expect(grid.hit(at(its.midX, button.midY, in: heads)) == .heading(column: under))
    scrollToEnd(grid)
    #expect(grid.hit(at(layout.wide - 1, 5, in: heads)) == .heading(column: layout.columns.count - 1))
    #expect(grid.hit(at(layout.wide + 1, 5, in: heads)) == .nothing)
  }

  @Test func inCompetenciesTheCodesStartAtTheirTopEdge() async throws {
    let grid = try await GridInWindow(mac, .competencies).grid
    let layout = grid.shown.layout
    let last = layout.columns.count - 1
    let (x, edge) = (layout.columns[last].left + 1, layout.head - 2 - GridHeadings.codes)
    #expect(grid.heading(at: NSPoint(x: x, y: edge - 1), column: last) == .title(layout.columns[last].piece))
    #expect(grid.heading(at: NSPoint(x: x, y: edge), column: last) == .code(last))
  }

  @Test func inScoresASlantedTitleIsItsOwnColumnsAllTheWayUp() async throws {
    let grid = try await GridInWindow(mac).grid
    let (layout, heads) = (grid.shown.layout, grid.heads)
    let (first, next, foot) = (layout.columns[0], layout.columns[1], layout.head - 2)
    // As far up as the next column is wide, the first title is over the middle of that column.
    let over = next.left + next.width / 2
    #expect(layout.column(at: over) == 1)
    #expect(grid.hit(at(over, foot - next.width, in: heads)) == .slanted(column: 0))
    #expect(grid.hit(at(first.width / 2, foot - 1, in: heads)) == .slanted(column: 0))
    // Left of the first title, which has leant away.
    #expect(grid.hit(at(1, 5, in: heads)) == .slanted(column: nil))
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

  @Test(arguments: [Rules.View.scores, .competencies])
  func theNamesAndTheHeadingsHideTheScoresUnderThem(_ view: Rules.View) async throws {
    let grid = try await GridInWindow(mac, view).grid
    let layout = grid.shown.layout
    // Small enough to scroll the first scores wholly under the names and the headings.
    grid.setFrameSize(NSSize(width: layout.names + 200, height: layout.head + 200))
    grid.layoutSubtreeIfNeeded()
    let gone = NSPoint(x: layout.names, y: layout.head)
    scroll(grid, to: gone)
    try #require(grid.contentView.bounds.origin == gone)
    /// The score under a point of the grid's own, were nothing over it.
    func hidden(_ x: CGFloat, _ y: CGFloat) -> (row: Int?, column: Int?) {
      (layout.row(at: gone.y + y - layout.head), layout.column(at: gone.x + x - layout.names))
    }
    func seen(_ x: CGFloat, _ y: CGFloat) -> NSPoint { at(gone.x + x, gone.y + y, in: grid.cells) }
    let (x, y) = (layout.names + 100, layout.head + 100)
    for (across, down) in [(20, y), (x, 5), (20, 5)] {
      let score = hidden(across, down)
      try #require(score.row != nil && score.column != nil)
    }
    let row = try #require(layout.row(at: gone.y + 100))
    #expect(grid.hit(seen(20, y)) == .name(row: row, isOnName: true))
    switch grid.hit(seen(x, 5)) {
    case .slanted, .heading: break
    case let other: Issue.record("The headings let a press through to \(other)")
    }
    #expect(grid.hit(seen(20, 5)) == .nothing)
    // Clear of all three, it is the score.
    let clear = hidden(x, y)
    #expect(grid.hit(seen(x, y)) == .score(row: try #require(clear.row), column: try #require(clear.column)))
  }
}
