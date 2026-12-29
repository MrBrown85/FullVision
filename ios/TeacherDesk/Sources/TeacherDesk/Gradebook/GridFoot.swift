import AppKit
import TeacherKit

/// The Class Averages, which stay in view at the foot while the students scroll under them. With room for every student
/// they are right under the last.
final class FootPart: GridPart {
  override func draw(_ dirty: NSRect) {
    let asked = dirty.intersection(bounds)
    Ink.fill(asked, Ink.colour(Look.bg))
    GridCells.averages(shown, marks, dirty: asked)
    Self.line(over: asked, in: bounds)
  }

  static func line(over dirty: NSRect, in bounds: NSRect) {
    Ink.fill(NSRect(x: dirty.minX, y: bounds.minY, width: dirty.width, height: 1), Ink.colour(Look.border))
  }

  /// What is under it is not what a screen reader is on.
  override func accessibilityHitTest(_ point: NSPoint) -> Any? { MainActor.assumeIsolated { spoken(at: point) } }

  private func spoken(at point: NSPoint) -> GridElement? {
    guard let window else { return nil }
    let at = convert(window.convertPoint(fromScreen: point), from: nil)
    return shown.layout.column(at: at.x).flatMap { grid?.cells.spokenAverage($0) }
  }
}

/// Class Average and the class's own grade, in the names' column at the foot.
final class FootName: GridPart {
  override func draw(_ dirty: NSRect) {
    let asked = dirty.intersection(bounds)
    Ink.fill(asked, Ink.colour(Look.bg))
    let box = NSRect(x: 0, y: 0, width: bounds.width - 2, height: bounds.height)
    GridNames.drawAverage(shown.sheet.classOverall, in: box, isTall: !shown.layout.isScores)
    Ink.fill(NSRect(x: bounds.maxX - 2, y: asked.minY, width: 2, height: asked.height), Ink.colour(Look.border))
  }

  override func accessibilityHitTest(_ point: NSPoint) -> Any? {
    MainActor.assumeIsolated { grid?.cells.spokenAverage(GridLayout.name) }
  }
}

extension GridScroll {
  /// How far down what shows of the sheet the Class Averages are.
  var footTop: CGFloat { footTop(in: contentView.bounds.height) }

  private func footTop(in high: CGFloat) -> CGFloat {
    let layout = shown.layout
    return max(layout.head, min(layout.head + CGFloat(layout.rows) * layout.row, high - layout.row))
  }

  func placeFoot() {
    let (layout, top) = (shown.layout, footTop)
    let across = NSRect(x: layout.names, y: top, width: layout.wide, height: layout.row)
    if foot.frame != across { foot.frame = across }
    // The bar that comes up while the grid is scrolled stays clear of the averages.
    let isAtEnd = scrollerStyle == .overlay && top + layout.row >= contentView.bounds.height
    let under = isAtEnd ? layout.row : 0
    if scrollerInsets.bottom != under { scrollerInsets.bottom = under }
    let y = contentView.frame.minY + top
    footName.frame = NSRect(
      x: 0, y: isFlipped ? y : bounds.height - y - layout.row, width: layout.names, height: layout.row)
  }

  /// Scrolls just far enough to bring a cell out from under the names, the headings, the averages and the edges.
  func reveal(_ place: Rules.Place) { reveal(row: Int(place.row), column: Int(place.column)) }

  /// With no row it is a heading, which only goes across. So does an average.
  func reveal(row: Int?, column: Int) {
    let (layout, clip) = (shown.layout, contentView.bounds)
    var origin = clip.origin
    if layout.columns.indices.contains(column) {
      let box = cells.box(0, column)
      if box.minX < clip.minX + layout.names {
        origin.x = box.minX - layout.names
      } else if box.maxX > clip.maxX {
        origin.x = box.maxX - clip.width
      }
    }
    if let row, row < layout.rows {
      let top = layout.head + CGFloat(row) * layout.row
      if top < clip.minY + layout.head {
        origin.y = top - layout.head
      } else if top + layout.row > clip.minY + footTop {
        origin.y = top + layout.row - footTop
      }
    }
    guard origin != clip.origin else { return }
    contentView.scroll(to: origin)
    reflectScrolledClipView(contentView)
  }

  /// The page has less room, for Class Results or a smaller window. The average they are for, or else the chosen cell,
  /// stays on screen if it was.
  func keepInView(from old: NSSize) {
    let (layout, sheet, clip) = (shown.layout, shown.sheet, contentView.bounds)
    guard clip.width < old.width || clip.height < old.height else { return }
    let open = layout.columns.firstIndex { sheet.pieces[$0.piece].assessment.id == marks.openOn }
    let average = open.map { Rules.Place(row: Double(layout.rows), column: Double($0)) }
    guard let place = average ?? marks.place else { return }
    let (row, column) = (Int(place.row), Int(place.column))
    let (box, was) = (cells.box(row, max(column, 0)), NSRect(origin: clip.origin, size: old))
    let isAcross = column < 0 || (box.minX >= was.minX + layout.names && box.maxX <= was.maxX)
    let isDown =
      row == layout.rows || (box.minY >= was.minY + layout.head && box.maxY <= was.minY + footTop(in: old.height))
    if isAcross, isDown { reveal(place) }
  }
}
