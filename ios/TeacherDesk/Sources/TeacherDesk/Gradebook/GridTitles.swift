import AppKit
import TeacherKit

/// The slanted titles over Scores: each leans at 45° over the columns to its right, on a stripe of its own colour.
@MainActor
enum GridTitles {
  /// The widest a column is: a reading benchmark's (model/gridSize.ts).
  private static let widest: CGFloat = 58
  private static let stripe: CGFloat = 4
  /// A line of a title: 12 px set solid.
  private static let line: CGFloat = 13.8
  private static let arrow = Ink.Pen(size: Look.textMd, weight: .regular, own: true)

  static func draw(_ shown: GridShown, lit: Int?, in bounds: NSRect, dirty: NSRect) {
    Ink.fill(dirty, Ink.colour(Look.bg))
    let high = bounds.height - 2
    // A title leans right by its height, so one to the left of what is asked for can cross it.
    let from = dirty.minX - high - widest
    for (at, piece) in shown.sheet.pieces.enumerated() {
      guard let first = piece.columns.first, first.left > from, first.left < dirty.maxX else { continue }
      draw(piece, first, high: high, room: shown.layout.titleRoom, isLit: lit == at)
    }
    Ink.fill(NSRect(x: dirty.minX, y: high, width: dirty.width, height: 2), Ink.colour(Look.border))
  }

  private static func draw(
    _ piece: Rules.SheetPiece, _ first: Rules.SheetColumn, high: CGFloat, room: CGFloat, isLit: Bool
  ) {
    let (left, column) = (CGFloat(first.left), CGFloat(first.width))
    let scoring = piece.assessment.scoring
    let isPoints = scoring == .points || scoring == .complete
    let colour = Ink.given(piece.assessment.colour) ?? Ink.colour(Look.border)
    let foot = high - stripe
    let wash = leaning(first, foot: foot)
    let fill = isPoints ? Ink.colour(Look.surface) : colour
    fill.withAlphaComponent(isLit ? 0.25 : isPoints ? 0.85 : 0.07).setFill()
    wash.fill()
    // The line between it and the next.
    let edge = NSBezierPath()
    edge.move(to: NSPoint(x: left + column, y: high))
    edge.line(to: NSPoint(x: left + column + high, y: 0))
    edge.lineWidth = 1
    Ink.colour(isLit ? Look.active : Look.dividerSubtle).setStroke()
    edge.stroke()
    Ink.fill(
      NSRect(x: left, y: foot, width: column, height: stripe), isPoints ? Ink.colour(Look.border) : colour)
    words(piece, from: left + column / 2 + 19, foot: foot, room: room, isLit: isLit)
  }

  /// The strip a title is on, leaning with it from its foot.
  private static func leaning(_ column: Rules.SheetColumn, foot: CGFloat) -> NSBezierPath {
    let (left, right) = (CGFloat(column.left), CGFloat(column.left + column.width))
    let strip = NSBezierPath()
    strip.move(to: NSPoint(x: left, y: foot))
    strip.line(to: NSPoint(x: right, y: foot))
    strip.line(to: NSPoint(x: right + foot, y: 0))
    strip.line(to: NSPoint(x: left + foot, y: 0))
    strip.close()
    return strip
  }

  /// The line round the title the keyboard is on.
  static func outline(_ piece: Rules.SheetPiece, high: CGFloat) {
    let strip = leaning(piece.columns[0], foot: high - stripe)
    strip.lineWidth = 2
    Ink.colour(Look.active).setStroke()
    strip.stroke()
  }

  /// The room a title has before its arrow.
  private static func nameRoom(_ room: CGFloat) -> CGFloat { max(0, room - 4 - Ink.width("▾", arrow)) }

  static func isCut(_ piece: Rules.SheetPiece, in room: CGFloat) -> Bool {
    Ink.width(piece.assessment.title, GridMeasure.title) > nameRoom(room)
  }

  /// Its title over its day and total, turned to run up the slant from the column's foot.
  private static func words(
    _ piece: Rules.SheetPiece, from: CGFloat, foot: CGFloat, room: CGFloat, isLit: Bool
  ) {
    guard let context = NSGraphicsContext.current?.cgContext else { return }
    context.saveGState()
    defer { context.restoreGState() }
    context.translateBy(x: from, y: foot)
    context.rotate(by: -.pi / 4)
    let name = Ink.words(piece.assessment.title, GridMeasure.title, Ink.colour(Look.text))
    let arrow = Ink.words("▾", Self.arrow, Ink.colour(isLit ? Look.active : Look.text3))
    let arrowWide = arrow.size().width
    let nameRoom = nameRoom(room)
    name.draw(
      with: NSRect(x: 0, y: -line * 2, width: nameRoom, height: line),
      options: [.usesLineFragmentOrigin, .truncatesLastVisibleLine])
    // Turned upright against the slant, so it points down as any menu's arrow does.
    context.saveGState()
    context.translateBy(x: min(nameRoom, name.size().width) + 4 + arrowWide / 2, y: -line * 1.5)
    context.rotate(by: .pi / 4)
    arrow.draw(at: NSPoint(x: -arrowWide / 2, y: -arrow.size().height / 2))
    context.restoreGState()
    var x: CGFloat = 0
    let quiet = Ink.colour(Look.text3)
    if !piece.line.isEmpty {
      let line = piece.needs.isEmpty ? piece.line : piece.line + " · "
      let day = Ink.words(line, GridMeasure.titleLine, quiet)
      day.draw(
        with: NSRect(x: 0, y: -self.line, width: room, height: self.line),
        options: [.usesLineFragmentOrigin, .truncatesLastVisibleLine])
      x = day.size().width
    }
    if !piece.needs.isEmpty, x < room {
      Ink.words(piece.needs, GridMeasure.title, Ink.colour(Look.mark2Words)).draw(
        with: NSRect(x: x, y: -line, width: room - x, height: line),
        options: [.usesLineFragmentOrigin, .truncatesLastVisibleLine])
    }
  }
}
