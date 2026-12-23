import SwiftUI
import TeacherKit

/// A sheet and where everything on it goes. The grid draws from this and nothing else.
struct GridShown: Equatable {
  let classId: Door.ClassId
  let sheet: Rules.Sheet
  let layout: GridLayout
}

/// What the pointer and the keyboard are on.
struct GridMarks: Equatable {
  /// The chosen cell. Column -1 is the student's name.
  var place: Rules.Place?
  var hoverRow: Int?
  var hoverColumn: Int?
  /// The cell whose box is open. It shows the box in place of its score.
  var typing: Rules.Place?
  /// What `hoverRow` is lit from, when that is the student's name and not a score.
  var onName: OnName?
  /// The assessment whose Return button the pointer is on.
  var onReturn: Int?
  /// The assessment whose title the pointer is on, in Competencies, where a click opens it.
  var onTitle: Int?
  /// The kind of work Show's pointer rests on. What it would hide is dimmed.
  var preview = Rules.Show.all
  /// The Class Average the keyboard is on, by its column.
  var average: Int?
  /// The assessment whose Class Results are open.
  var openOn: Door.AssessmentId?
  /// The grid has the keyboard.
  var hasKeyboard = false

  /// The pointer is in the name's cell or on its words, or the name's menu is open.
  enum OnName { case cell, words, menu }
}

/// What lies over the sheet: the chosen cell, the box a score is typed in, and what is said beside a cell.
struct GridOver: Equatable {
  var chosen: Chosen?
  var box: OpenBox?
  var said: CellSaid?
  var openOn: Door.AssessmentId?
  var preview = Rules.Show.all
}

/// Where the rows and columns are. The widths, heights and which columns there are come from the page rules
/// (Rules.readSheet, Rules.sizesOf); this lays them side by side.
struct GridLayout: Equatable {
  struct Column: Equatable {
    /// The assessment it belongs to, and its place among that one's columns.
    let piece: Int
    let within: Int
    let left: CGFloat
    let width: CGFloat
    let startsGroup: Bool
    let isAlt: Bool
  }

  /// The name's column, to the keyboard: left of the first score (model/moves.ts).
  static let name = -1

  let view: Rules.View
  let names: CGFloat
  /// The slanted titles' height, without the line under them.
  let titles: CGFloat
  /// The headings' height, with the line under them.
  let head: CGFloat
  let row: CGFloat
  /// The room along a slanted title's line.
  let titleRoom: CGFloat
  let columns: [Column]
  /// The students. The Class Average is one more row under them.
  let rows: Int
  /// The window is short, and so are the rows.
  let isShort: Bool

  @MainActor
  init(_ sheet: Rules.Sheet, _ view: Rules.View, _ sizes: Rules.Sizes, hasPicker: Bool, isShort: Bool) {
    self.view = view
    self.isShort = isShort
    names = sizes.names
    titles = sizes.titles
    row = sizes.row
    titleRoom = sizes.titleRoom
    rows = sheet.rows.count
    columns = sheet.pieces.enumerated().flatMap { at, piece in
      piece.columns.enumerated().map { within, column in
        Column(
          piece: at, within: within, left: column.left, width: column.width, startsGroup: column.startsGroup,
          isAlt: column.isAlt)
      }
    }
    head =
      view == .scores
      ? sizes.titles + sizes.edge
      : GridHeadings.height(sheet.pieces, hasPicker: hasPicker, edge: sizes.edge)
  }

  var isScores: Bool { view == .scores }
  /// The columns' width together.
  var wide: CGFloat { columns.last.map { $0.left + $0.width } ?? 0 }
  /// Slanted titles lean past the last column by their height, and the sheet scrolls that much further to show them.
  var lean: CGFloat { isScores ? head : 0 }
  /// Everything under the headings: the students and the Class Average.
  var tall: CGFloat { CGFloat(rows + 1) * row }
  var size: NSSize { NSSize(width: names + wide + lean, height: head + tall) }

  /// A score's box, among the scores.
  func cell(_ row: Int, _ column: Int) -> NSRect {
    guard columns.indices.contains(column) else { return .zero }
    return NSRect(x: columns[column].left, y: CGFloat(row) * self.row, width: columns[column].width, height: self.row)
  }

  /// The row at a height under the headings, the Class Average's among them. Nil past the last.
  func row(at y: CGFloat) -> Int? {
    let at = Int((y / row).rounded(.down))
    return y >= 0 && at <= rows ? at : nil
  }

  func column(at x: CGFloat) -> Int? {
    columns.firstIndex { x >= $0.left && x < $0.left + $0.width }
  }

  /// The column whose slanted title is at a point, so far up from the titles' foot (model/gridSize.ts, `titleAt`).
  func title(at x: CGFloat, up: CGFloat) -> Int? {
    x < up ? nil : columns.firstIndex { x - up < $0.left + $0.width }
  }

  /// The rows a strip of the sheet crosses.
  func rows(from top: CGFloat, to bottom: CGFloat) -> Range<Int> {
    let first = max(0, Int((top / row).rounded(.down)))
    let last = min(rows + 1, Int((bottom / row).rounded(.up)))
    return first..<max(first, last)
  }

  /// The columns a strip of the sheet crosses.
  func columns(from left: CGFloat, to right: CGFloat) -> Range<Int> {
    let first = columns.firstIndex { $0.left + $0.width > left } ?? columns.count
    let last = columns.lastIndex { $0.left < right }.map { $0 + 1 } ?? first
    return first..<max(first, last)
  }
}

/// What the page rules ask a screen to measure in its own fonts (model/gridSize.ts, `Measured`).
@MainActor
enum GridMeasure {
  static let name = Ink.Pen(size: Look.textBase, weight: .medium)
  static let tag = Ink.Pen(size: 12, weight: .bold, mono: true)
  static let word = Ink.Pen(size: 12, weight: .semibold)
  static let title = Ink.Pen(size: 12, weight: .semibold)
  static let titleLine = Ink.Pen(size: 12, weight: .regular)
  /// A tag's sides, and the gap before it.
  static let tagRoom: CGFloat = 8 + 4
  /// Round a name: its row's sides, the gap before the grade, and the line beside the names.
  private static let roundName: CGFloat = 12 + 12 + 8 + 2

  static func grade(isTall: Bool) -> Ink.Pen { Ink.Pen(size: isTall ? 13 : 12, weight: .bold) }

  /// The second line of a slanted title, as it is drawn: its day and total, then Needs a Category.
  static func secondLine(_ piece: Rules.SheetPiece) -> String {
    [piece.line, piece.needs].filter { !$0.isEmpty }.joined(separator: " · ")
  }

  /// The names' width and the titles' height the teacher dragged to, where they have.
  struct Kept {
    var names: Double?
    var titles: Double?
  }

  static func of(
    _ sheet: Rules.Sheet, _ view: Rules.View, gridWidth: CGFloat, isShort: Bool, kept: Kept
  ) -> Rules.Measured {
    let isTall = view == .competencies
    let longestName = sheet.rows.map { row in
      let tags = row.student.designations.reduce(0) { $0 + Ink.width($1.code, tag) + tagRoom }
      let lines =
        row.overall.grades.map { Ink.width($0.text, grade(isTall: isTall)) }
        + [Ink.width(row.overall.word.isEmpty ? "—" : row.overall.word, word)]
      return Ink.width(row.student.name, name) + tags + (lines.max() ?? 0) + roundName
    }.max()
    let longestTitle =
      isTall
      ? 0
      : sheet.pieces.flatMap { [Ink.width($0.assessment.title, title), Ink.width(secondLine($0), titleLine)] }.max()
    return Rules.Measured(
      longestName: longestName ?? 0, longestTitle: longestTitle ?? 0, gridWidth: gridWidth, isShort: isShort,
      isTall: isTall, namesKept: kept.names, titlesKept: kept.titles)
  }
}
