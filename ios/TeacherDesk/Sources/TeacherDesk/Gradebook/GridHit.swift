import Foundation
import TeacherKit

/// What a point in the grid is on.
enum GridHit: Equatable {
  case score(row: Int, column: Int)
  case name(row: Int, isOnName: Bool)
  /// On the Return button under an assessment's title, in Competencies.
  case returns(piece: Int, column: Int)
  /// On the slanted titles, which lean over the columns to their right.
  case slanted(column: Int?)
  /// On an assessment's title or a code under it, in Competencies.
  case heading(column: Int)
  case nothing
}

/// What is at a point in each part of the grid, by that part's own measure.
@MainActor
extension GridShown {
  /// Among the names. Class Average, under them, is no one's, and it hides the averages of the columns scrolled under it.
  func hit(onNames point: CGPoint) -> GridHit? {
    guard let row = layout.row(at: point.y) else { return nil }
    guard row < layout.rows else { return .nothing }
    let box = CGRect(x: 0, y: CGFloat(row) * layout.row, width: layout.names, height: layout.row)
    return .name(row: row, isOnName: GridNames.isOnName(point, sheet.rows[row], in: box))
  }

  func hit(onHeads point: CGPoint) -> GridHit {
    if layout.isScores { return .slanted(column: layout.title(at: point.x, up: layout.head - 2 - point.y)) }
    guard let column = layout.column(at: point.x) else { return .nothing }
    let piece = layout.columns[column].piece
    let isOnReturn = GridHeadings.returnBox(self, at: piece)?.contains(point) == true
    return isOnReturn ? .returns(piece: piece, column: column) : .heading(column: column)
  }

  /// On the whole sheet, which runs under the names and the headings.
  func hit(onCells point: CGPoint) -> GridHit {
    guard let row = layout.row(at: point.y - layout.head), let column = layout.column(at: point.x - layout.names)
    else { return .nothing }
    return .score(row: row, column: column)
  }
}
