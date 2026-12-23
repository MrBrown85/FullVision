import AppKit
import TeacherKit

/// What the pointer is on in the grid, and the row, column and button it lights there.
extension GridScroll {
  /// What a point in the window is on.
  enum Hit: Equatable {
    case score(row: Int, column: Int)
    case name(row: Int, isOnName: Bool)
    case heading(column: Int)
    /// On the Return button under an assessment's title, in Competencies.
    case returns(piece: Int, column: Int)
    /// On the slanted titles, which lean over the columns to their right.
    case slanted(x: CGFloat, up: CGFloat)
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
    marked.onReturn = nil
    let on = inWindow.map(hit) ?? .nothing
    if case .name(let row, true) = on { cards.rest(on: name(in: row)) } else { cards.rest(on: nil) }
    switch on {
    case .returns(let piece, let column): (marked.hoverRow, marked.hoverColumn, marked.onReturn) = (nil, column, piece)
    case .score(let row, let column):
      (marked.hoverRow, marked.hoverColumn) = (row < shown.layout.rows ? row : nil, column)
    case .name(let row, _): (marked.hoverRow, marked.hoverColumn) = (row, nil)
    case .heading(let column): (marked.hoverRow, marked.hoverColumn) = (nil, column)
    case .slanted(let x, let up): return lightTitle(x, up)
    case .nothing: (marked.hoverRow, marked.hoverColumn) = (nil, nil)
    }
    moves += 1
    mark(marked)
  }

  /// Lights the column whose slanted title the pointer is on, once the page rules have said which.
  private func lightTitle(_ x: CGFloat, _ up: CGFloat) {
    moves += 1
    let asked = moves
    Task { [weak self] in
      guard let self else { return }
      let column = await titleAt(x, up)
      guard asked == moves else { return }
      light(column)
    }
  }

  func light(_ column: Int?) {
    var marked = marks
    (marked.hoverRow, marked.hoverColumn) = (nil, column)
    mark(marked)
  }
}
