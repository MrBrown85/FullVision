import AppKit
import TeacherKit

/// What the pointer is on in the grid, and the row, column and button it lights there.
extension GridScroll {
  /// What a point in the window is on.
  enum Hit: Equatable {
    case score(row: Int, column: Int)
    case name(row: Int, isOnName: Bool)
    /// On the Return button under an assessment's title, in Competencies.
    case returns(piece: Int, column: Int)
    /// On the slanted titles, which lean over the columns to their right.
    case slanted(x: CGFloat, up: CGFloat)
    /// On an assessment's title or a code under it, in Competencies.
    case heading(column: Int)
    case nothing
  }

  func hit(_ inWindow: NSPoint) -> Hit {
    let layout = shown.layout
    guard !corner.frame.contains(convert(inWindow, from: nil)) else { return .nothing }
    let onNames = people.convert(inWindow, from: nil)
    if people.bounds.contains(onNames), let row = layout.row(at: onNames.y), row < layout.rows {
      let box = NSRect(x: 0, y: CGFloat(row) * layout.row, width: layout.names, height: layout.row)
      return .name(row: row, isOnName: GridNames.isOnName(onNames, shown.sheet.rows[row], in: box))
    }
    let onHeads = heads.convert(inWindow, from: nil)
    if heads.bounds.contains(onHeads) {
      if layout.isScores { return .slanted(x: onHeads.x, up: layout.head - 2 - onHeads.y) }
      guard let column = layout.column(at: onHeads.x) else { return .nothing }
      let piece = layout.columns[column].piece
      let isOnReturn = GridHeadings.returnBox(shown, at: piece)?.contains(onHeads) == true
      return isOnReturn ? .returns(piece: piece, column: column) : .heading(column: column)
    }
    let onCells = cells.convert(inWindow, from: nil)
    guard cells.visibleRect.contains(onCells), let row = layout.row(at: onCells.y - layout.head),
      let column = layout.column(at: onCells.x - layout.names)
    else { return .nothing }
    return .score(row: row, column: column)
  }

  /// Lights the row and the column under the pointer.
  func hover(_ inWindow: NSPoint?) {
    guard !isMenuOpen else { return }
    var marked = marks
    (marked.hoverRow, marked.hoverColumn, marked.onName, marked.onReturn, marked.onTitle) = (nil, nil, nil, nil, nil)
    let on = inWindow.map(hit) ?? .nothing
    if case .name(let row, true) = on { cards.rest(on: name(in: row)) } else { cards.rest(on: nil) }
    if case .score(shown.layout.rows, let column) = on { averages.rest(on: column) } else { averages.rest(on: nil) }
    var heading: Heading?
    switch on {
    case .returns(let piece, _): marked.onReturn = piece
    case .score(let row, let column):
      (marked.hoverRow, marked.hoverColumn) = (row < shown.layout.rows ? row : nil, column)
    case .name(let row, let isOnName): (marked.hoverRow, marked.onName) = (row, isOnName ? .words : .cell)
    case .slanted(let x, let up): return lightTitle(x, up)
    case .heading(let column):
      heading = inWindow.map { self.heading(at: heads.convert($0, from: nil), column: column) }
      if case .title(let piece) = heading { marked.onTitle = piece }
    case .nothing: break
    }
    tips.rest(on: heading)
    moves += 1
    mark(marked)
  }

  /// Lights the column whose slanted title the pointer is on, once the page rules have said which.
  private func lightTitle(_ x: CGFloat, _ up: CGFloat) {
    moves += 1
    let asked = moves
    Task { [weak self] in
      guard let self else { return }
      let column = await model.title(at: x, up: up)
      guard asked == moves else { return }
      light(column: column)
      tips.rest(on: column.map { .title($0) })
    }
  }

  private func light(row: Int? = nil, column: Int?, onName: GridMarks.OnName? = nil) {
    var marked = marks
    (marked.hoverRow, marked.hoverColumn, marked.onName) = (row, column, onName)
    mark(marked)
  }

  /// Keeps what a menu is on lit until it closes, wherever the pointer goes.
  func hold(row: Int? = nil, column: Int? = nil, onName: GridMarks.OnName? = nil, _ open: () async -> Void) async {
    moves += 1
    isMenuOpen = true
    light(row: row, column: column, onName: onName)
    await open()
    isMenuOpen = false
    hover(window?.mouseLocationOutsideOfEventStream)
  }
}
