import Foundation
import TeacherKit

/// Which heading is where, and what it stands for.
extension GridShown {
  /// A heading's column, or a title's first.
  func column(of heading: Heading) -> Int {
    switch heading {
    case .title(let at): layout.columns.firstIndex { $0.piece == at } ?? 0
    case .code(let at): at
    }
  }

  /// Where a heading is among the headings. A slanted title's is over its own column, where its foot is.
  @MainActor
  func box(of heading: Heading) -> CGRect {
    let (column, foot) = (layout.columns[column(of: heading)], layout.head - 2)
    let codes = layout.isScores ? foot : foot - GridHeadings.codes
    if case .code = heading { return CGRect(x: column.left, y: codes, width: column.width, height: GridHeadings.codes) }
    let width = layout.isScores ? column.width : sheet.pieces[column.piece].width
    return CGRect(x: column.left, y: 0, width: width, height: codes)
  }

  /// A code in full, or a title too long for its heading.
  @MainActor
  func about(_ heading: Heading) -> HeadingAbout? {
    let column = layout.columns[column(of: heading)]
    let piece = sheet.pieces[column.piece]
    guard case .code = heading else {
      let isCut = layout.isScores ? GridTitles.isCut(piece, in: layout.titleRoom) : GridHeadings.isCut(piece)
      return isCut ? HeadingAbout(words: piece.assessment.title) : nil
    }
    return piece.columns[column.within].row.map { row in
      HeadingAbout(code: row.isCode ? row.name : "", words: row.about, folder: row.folder, iCan: row.iCan)
    }
  }

  /// The heading at a point among the upright ones, in Competencies.
  @MainActor
  func heading(at point: CGPoint, column: Int) -> Heading {
    let isOnCode = point.y >= layout.head - 2 - GridHeadings.codes
    return isOnCode ? .code(column) : .title(layout.columns[column].piece)
  }
}
