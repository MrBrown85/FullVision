import AppKit
import TeacherKit

/// One part of the grid, drawn by us. AppKit asks only for what has changed or has just scrolled into view.
class GridPart: NSView {
  var shown: GridShown
  var marks = GridMarks()
  weak var grid: GridScroll?

  init(_ shown: GridShown) {
    self.shown = shown
    super.init(frame: .zero)
    clipsToBounds = true
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) { nil }

  override var isFlipped: Bool { true }
  override var isOpaque: Bool { true }
}

/// The whole sheet, which scrolls: the scores, with room under them for the Class Averages (GridFoot.swift), below and to the right of where the headings and
/// the names stay. To a screen reader it is the table (GridAccess.swift).
final class CellsPart: GridPart, NSViewToolTipOwner {
  /// The rows and cells a screen reader moves through. Made when one first asks.
  var access: GridAccess?
  var label = ""
  /// The average the keyboard was last on (GridOnAverages.swift).
  var last = 0

  override func draw(_ dirty: NSRect) {
    let layout = shown.layout
    Ink.fill(dirty, Ink.colour(Look.surface))
    guard let context = NSGraphicsContext.current?.cgContext else { return }
    context.saveGState()
    defer { context.restoreGState() }
    context.translateBy(x: layout.names, y: layout.head)
    let inside = dirty.offsetBy(dx: -layout.names, dy: -layout.head)
      .intersection(NSRect(x: 0, y: 0, width: layout.wide, height: layout.tall))
    if !inside.isEmpty { GridCells.draw(shown, marks, dirty: inside) }
  }

  /// A score's box on the sheet, or an average's where it is now: over the sheet, at the foot of what shows of it.
  func box(_ row: Int, _ column: Int) -> NSRect {
    var box = shown.layout.cell(row, column).offsetBy(dx: shown.layout.names, dy: shown.layout.head)
    if row == shown.layout.rows, let grid { box.origin.y = grid.contentView.bounds.minY + grid.footTop }
    return box
  }

  /// What a cell says when the pointer rests on it.
  func view(
    _ view: NSView, stringForToolTip tag: NSView.ToolTipTag, point: NSPoint, userData data: UnsafeMutableRawPointer?
  ) -> String {
    let layout = shown.layout
    guard point.y < box(layout.rows, 0).minY,
      let row = layout.row(at: point.y - layout.head), row < layout.rows,
      let column = layout.column(at: point.x - layout.names)
    else { return "" }
    return shown.sheet.rows[row].scores[column].tip
  }

  /// A tip for each cell in view that has something to say.
  func refreshTips() {
    removeAllToolTips()
    let (layout, seen) = (shown.layout, visibleRect.offsetBy(dx: -shown.layout.names, dy: -shown.layout.head))
    for row in layout.rows(from: seen.minY, to: seen.maxY) where row < layout.rows {
      for column in layout.columns(from: seen.minX, to: seen.maxX)
      where !shown.sheet.rows[row].scores[column].tip.isEmpty {
        addToolTip(box(row, column), owner: self, userData: nil)
      }
    }
  }
}

/// The names, which stay at the left while the scores scroll under them.
final class NamesPart: GridPart, NSViewToolTipOwner {
  /// A tip on each tag beside a name, which says the designation in full.
  func refreshTips() {
    removeAllToolTips()
    for row in shown.sheet.rows.indices { tags(row).forEach { addToolTip($0, owner: self, userData: nil) } }
  }

  private func tags(_ row: Int) -> [NSRect] {
    let box = NSRect(x: 0, y: CGFloat(row) * shown.layout.row, width: bounds.width - 2, height: shown.layout.row)
    return GridNames.placed(shown.sheet.rows[row].student, in: box).tags
  }

  func view(
    _ view: NSView, stringForToolTip tag: NSView.ToolTipTag, point: NSPoint, userData data: UnsafeMutableRawPointer?
  ) -> String {
    guard let row = shown.layout.row(at: point.y), row < shown.layout.rows,
      let at = tags(row).firstIndex(where: { $0.contains(point) })
    else { return "" }
    return shown.sheet.rows[row].student.designations[at].words
  }

  override func draw(_ dirty: NSRect) {
    GridNames.draw(shown, marks, in: bounds, dirty: dirty.intersection(bounds))
  }
}

/// The headings, which stay at the top: slanted titles in Scores, each assessment over its codes in Competencies.
final class HeadsPart: GridPart {
  /// The heading the keyboard was last on (GridOnHeadings.swift).
  var last = Heading.title(0)

  override func draw(_ dirty: NSRect) {
    let asked = dirty.intersection(bounds)
    if shown.layout.isScores {
      GridTitles.draw(shown, lit: marks.hoverColumn, in: bounds, dirty: asked)
    } else {
      GridHeadings.draw(shown, marks, in: bounds, dirty: asked)
    }
    guard window?.firstResponder === self, !shown.sheet.pieces.isEmpty else { return }
    if case .title(let at) = stop, shown.layout.isScores {
      GridTitles.outline(shown.sheet.pieces[at], high: bounds.height - 2)
    } else {
      Ink.outline(shown.box(of: stop), Ink.colour(Look.active))
    }
  }
}

/// Return 3 Graded under a title is drawn, so a screen reader is told of each one: a button it can press, which says
/// whose grades they are.
extension HeadsPart {
  override func accessibilityChildren() -> [Any]? {
    guard !shown.layout.isScores else { return spokenHeadings }
    let returns = shown.sheet.pieces.indices.compactMap { at -> GridElement? in
      let piece = shown.sheet.pieces[at]
      guard !piece.returns.isEmpty, let column = shown.layout.columns.firstIndex(where: { $0.piece == at })
      else { return nil }
      let button = GridElement()
      button.setAccessibilityRole(.button)
      button.setAccessibilityParent(self)
      button.setAccessibilityLabel("\(piece.returns), \(piece.assessment.title)")
      button.setAccessibilityHelp(piece.returnsTip)
      button.index = at
      button.frame = { [weak self] in
        guard let self, let box = GridHeadings.returnBox(shown, at: at) else { return .zero }
        return onScreen(box)
      }
      button.press = { [weak self] in self?.grid?.menus.returns(column) }
      return button
    }
    return returns + spokenHeadings
  }
}
