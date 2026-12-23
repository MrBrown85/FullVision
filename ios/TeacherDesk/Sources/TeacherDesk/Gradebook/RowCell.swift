import AppKit
import TeacherKit

/// One student's level on one competency or criterion, or their score on work with only one, in Competencies.
@MainActor
enum RowCell {
  private static let score = Ink.Pen(size: Look.textBase, weight: .bold, mono: true)
  private static let outOf = Ink.Pen(size: Look.textSm, weight: .regular, mono: true)
  private static let percent = Ink.Pen(size: Look.textXs, weight: .medium, mono: true)
  private static let tick = Ink.Pen(size: Look.textLg, weight: .bold)
  /// No score on a whole piece, and none on one level of it.
  private static let empty = Ink.Pen(size: Look.textBase, weight: .regular, mono: true)
  private static let dash = Ink.Pen(size: Look.textXs, weight: .bold, mono: true)
  private static let tile = NSSize(width: 34, height: 28)

  static func draw(
    _ column: Rules.SheetColumn, _ mark: Rules.SheetMark, _ score: Rules.SheetScore, in box: NSRect,
    _ state: CellState
  ) {
    guard let row = column.row else { return }
    if state.isLit {
      Ink.fill(box, Ink.colour(Look.activeLight))
    } else if state.isAltRow {
      Ink.fill(box, Ink.colour(column.isAlt ? Look.overlayHover : Look.rowAlt))
    }
    if !state.isFirstRow {
      Ink.fill(NSRect(x: box.minX, y: box.minY, width: box.width, height: 0.5), Ink.colour(Look.dividerMedium))
    }
    if column.startsGroup { Marks.parting(box) }
    let hasTile = !state.isTyping && drawScore(row, mark, score, in: box)
    // Points and Complete have no tile to outline, so the cell is.
    if mark.waiting.draft, !hasTile {
      Ink.dashes(round: box.insetBy(dx: 4, dy: 4), radius: 6, Ink.colour(Look.text3))
    }
  }

  /// Gives back whether it drew a level's tile.
  private static func drawScore(
    _ row: Door.Column, _ mark: Rules.SheetMark, _ score: Rules.SheetScore, in box: NSRect
  ) -> Bool {
    let piece = mark.shown
    if piece.kind == .missing || piece.kind == .excused {
      let text = piece.kind == .missing ? Shared.missingMark : Shared.excusedMark
      Marks.status(text, in: box, mono: row.takes != .piece)
    } else if let points = score.points {
      draw(points, isLate: piece.late, in: box)
    } else if row.takes == .piece, piece.kind != .none {
      let isTick = piece.kind == .complete || piece.kind == .incomplete
      let colour = Ink.colour(isTick ? (piece.kind == .complete ? Look.mark3 : Look.mark1) : Look.text)
      let words = Ink.words(piece.text, isTick ? tick : self.score, colour)
      line([words], isLate: piece.late, in: box)
    } else if row.takes == .piece {
      Ink.centre(Ink.words("—", empty, Ink.colour(Look.text3)), in: box)
    } else if let level = score.level {
      draw(level, isLate: piece.late, isDraft: mark.waiting.draft, in: box)
      return true
    }
    return false
  }

  /// Words side by side on the cell's middle line, with L after them when the work was late.
  private static func line(_ words: [NSAttributedString], isLate: Bool, in box: NSRect) {
    let late: CGFloat = isLate ? 2 + Ink.pillWidth(Shared.lateMark, pen: Marks.pen, sides: Look.space1, least: 16) : 0
    let wide = words.reduce(0) { $0 + $1.size().width } + late
    var x = box.midX - wide / 2
    for word in words {
      let size = word.size()
      word.draw(at: NSPoint(x: x, y: box.midY - size.height / 2))
      x += size.width
    }
    if isLate {
      Marks.after(
        late: true, separate: false, topRight: NSPoint(x: x + late, y: box.midY - 8), side: 16, sides: Look.space1)
    }
  }

  /// "33.5/40" over its percent.
  private static func draw(_ points: Door.PointsShown, isLate: Bool, in box: NSRect) {
    let top = [
      Ink.words(points.points, score, Ink.colour(Look.text)),
      Ink.words("/\(points.outOf)", outOf, Ink.colour(Look.text3)),
    ]
    let (high, low) = ((score.size * 1.1).rounded(.up), percent.size)
    let y = box.midY - (high + 1 + low) / 2
    line(top, isLate: isLate, in: NSRect(x: box.minX, y: y, width: box.width, height: high))
    Ink.centre(
      Ink.words(points.percent, percent, Ink.colour(Look.text3)),
      in: NSRect(x: box.minX, y: y + high + 1, width: box.width, height: low))
  }

  /// A level on its own colour. Graded and not returned, it is outlined in place of filled.
  private static func draw(_ level: Door.RowShown, isLate: Bool, isDraft: Bool, in box: NSRect) {
    let at = NSRect(
      x: box.midX - tile.width / 2, y: box.midY - tile.height / 2, width: tile.width, height: tile.height)
    let colour = Ink.level(level.level)
    guard level.level > 0 else {
      if isDraft { Ink.dashes(round: at, radius: Look.radiusXs, colour) }
      return Ink.centre(Ink.words("—", dash, Ink.colour(Look.text3).withAlphaComponent(0.5)), in: at)
    }
    let shape = NSBezierPath(roundedRect: at, xRadius: Look.radiusXs, yRadius: Look.radiusXs)
    if isDraft {
      Ink.dashes(round: at, radius: Look.radiusXs, colour)
    } else {
      colour.setFill()
      shape.fill()
      if level.mixed { stripes(in: at, shape) }
    }
    let words = isDraft ? Ink.draftWords(level.level) : Ink.colour(Look.onMark)
    Ink.centre(Ink.words(level.text, score, words), in: at)
    guard isLate else { return }
    // Late sits on the tile's corner.
    let wide = Ink.pillWidth(Shared.lateMark, pen: Marks.pen, sides: Look.space1, least: 16)
    let late = NSRect(x: at.maxX + 6 - wide, y: at.minY - 5, width: wide, height: 16)
    Ink.colour(Look.surface).setFill()
    NSBezierPath(roundedRect: late.insetBy(dx: -1.5, dy: -1.5), xRadius: 5, yRadius: 5).fill()
    Marks.after(
      late: true, separate: false, topRight: NSPoint(x: late.maxX, y: late.minY), side: 16, sides: Look.space1)
  }

  /// The criteria behind a level disagree, and it is the lowest: slanted lines across its tile.
  private static func stripes(in at: NSRect, _ shape: NSBezierPath) {
    NSGraphicsContext.saveGraphicsState()
    defer { NSGraphicsContext.restoreGraphicsState() }
    shape.addClip()
    let lines = NSBezierPath()
    lines.lineWidth = 3
    var x = at.minX - at.height
    while x < at.maxX {
      lines.move(to: NSPoint(x: x, y: at.maxY))
      lines.line(to: NSPoint(x: x + at.height, y: at.minY))
      x += 8.5
    }
    Ink.colour(Look.onFill).withAlphaComponent(0.32).setStroke()
    lines.stroke()
  }
}
