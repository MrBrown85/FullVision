import AppKit
import TeacherKit

/// What the pointer and the keyboard make of one cell.
struct CellState {
  let isFirstRow: Bool
  let isAltRow: Bool
  /// The window is short, and so is the cell.
  let isShort: Bool
  /// Its row or its column is under the pointer, or in Scores the keyboard is on it.
  let isLit: Bool
  let isHovered: Bool
  /// Its box is open over it.
  var isTyping = false
}

/// The scores themselves, and the Class Average of each column.
@MainActor
enum GridCells {
  static func draw(_ shown: GridShown, _ marks: GridMarks, dirty: NSRect) {
    Ink.fill(dirty, Ink.colour(Look.surface))
    let (sheet, layout) = (shown.sheet, shown.layout)
    let columns = sheet.pieces.flatMap(\.columns)
    for row in layout.rows(from: dirty.minY, to: dirty.maxY) where row < layout.rows {
      // The line at the start of an assessment lies half over the column before it.
      for at in layout.columns(from: dirty.minX, to: dirty.maxX + 1.5) {
        let (box, column) = (layout.cell(row, at), columns[at])
        let isLit = marks.hoverColumn == at
        let student = sheet.rows[row]
        let place = Rules.Place(row: Double(row), column: Double(at))
        let hasKeyboard = layout.isScores && marks.hasKeyboard && marks.place == place
        let state = CellState(
          isFirstRow: row == 0, isAltRow: row % 2 == 1, isShort: layout.isShort,
          isLit: isLit || marks.hoverRow == row || hasKeyboard, isHovered: isLit && marks.hoverRow == row,
          isTyping: marks.typing == place)
        let mark = student.marks[layout.columns[at].piece]
        if layout.isScores {
          ScoreCell.draw(mark, in: box, state)
        } else {
          RowCell.draw(column, mark, student.scores[at], in: box, state)
        }
        if !mark.waits(for: marks.preview) { Ink.dim(box, over: Look.surface) }
      }
    }
    // The chosen cell's line lies across its edge, over its neighbours.
    if let place = marks.place, Int(place.row) < layout.rows, layout.columns.indices.contains(Int(place.column)) {
      let box = layout.cell(Int(place.row), Int(place.column))
      if box.insetBy(dx: -1, dy: -1).intersects(dirty) { Ink.outline(box, Ink.colour(Look.active), inset: -1) }
    }
  }

  /// The averages, in a row of their own.
  static func averages(_ shown: GridShown, _ marks: GridMarks, dirty: NSRect) {
    let (sheet, layout) = (shown.sheet, shown.layout)
    let columns = sheet.pieces.flatMap(\.columns)
    for at in layout.columns(from: dirty.minX, to: dirty.maxX + 1.5) {
      let (box, column) = (layout.cell(0, at), layout.columns[at])
      let isOpen = marks.openOn == sheet.pieces[column.piece].assessment.id
      GridAverages.draw(columns[at], in: box, starts: column.startsGroup, isLit: marks.hoverColumn == at || isOpen)
      if isOpen || marks.average == at { Ink.outline(box, Ink.colour(Look.active)) }
    }
  }
}

/// The small marks a score can carry, the same in a cell and in the key.
@MainActor
enum Marks {
  static let pen = Ink.Pen(size: Look.textXs, weight: .bold)

  /// Where one assessment's columns end and the next one's begin: a line across the edge.
  static func parting(_ box: NSRect) {
    Ink.fill(NSRect(x: box.minX - 1.5, y: box.minY, width: 3, height: box.height), Ink.colour(Look.border2))
  }

  /// M or EXC, with its middle at the middle of `box`.
  static func status(_ text: String, in box: NSRect, mono: Bool = false) {
    let pen = Ink.Pen(size: Self.pen.size, weight: Self.pen.weight, mono: mono)
    let fill = Ink.colour(text == Shared.missingMark ? Look.score1Dark : Look.accentPurple)
    let wide = Ink.pillWidth(text, pen: pen, sides: Look.space1, spread: 0.02)
    let look = Ink.Pill(
      pen: pen, fill: fill, words: Ink.colour(Look.onMark), sides: Look.space1, height: 20, spread: 0.02)
    Ink.pill(text, at: NSPoint(x: box.midX - wide / 2, y: box.midY - 10), look)
  }

  /// L and S, side by side, ending at `right`. `side` is how tall and at least how wide each is.
  static func after(late: Bool, separate: Bool, topRight: NSPoint, side: CGFloat, sides: CGFloat) {
    var x = topRight.x
    let all = [(late, Shared.lateMark, Look.markLate), (separate, Shared.separateMark, Look.markSeparate)]
    for (isOn, letter, fill) in all where isOn {
      let wide = Ink.pillWidth(letter, pen: pen, sides: sides, least: side)
      x -= wide
      let look = Ink.Pill(
        pen: pen, fill: Ink.colour(fill), words: Ink.colour(Look.onMark), sides: sides, height: side, least: side)
      Ink.pill(letter, at: NSPoint(x: x, y: topRight.y), look)
      x -= 2
    }
  }

  /// Work that has come in and waits to be graded.
  static func toGrade(in box: NSRect) {
    let tray = NSRect(x: box.midX - 11, y: box.midY - 9, width: 22, height: 18)
    Ink.colour(Look.activeFill).setFill()
    NSBezierPath(roundedRect: tray, xRadius: 4, yRadius: 4).fill()
    Ink.symbol("tray", size: 11, weight: .bold, Ink.colour(Look.onFill), in: tray)
  }
}

/// One student's score on one assessment, in Scores.
@MainActor
enum ScoreCell {
  private static let text = Ink.Pen(size: Look.textSm, weight: .semibold)
  private static let small = Ink.Pen(size: Look.textXs, weight: .semibold)

  static func draw(_ mark: Rules.SheetMark, in box: NSRect, _ state: CellState) {
    let (shown, waiting) = (mark.shown, mark.waiting)
    let level = waiting.toGrade ? 0 : shown.level
    let isTick = shown.kind == .complete || shown.kind == .incomplete
    let colour = isTick ? Ink.colour(shown.kind == .complete ? Look.mark3 : Look.mark1) : Ink.levelWords(level)
    if state.isLit {
      Ink.fill(box, Ink.colour(Look.activeLight))
    } else if let tint = Ink.tint(level), !waiting.draft, !isTick {
      Ink.fill(box, tint)
    } else if state.isAltRow, level == 0 {
      Ink.fill(box, Ink.colour(Look.rowAlt))
    }
    let line = Ink.colour(Look.dividerSubtle)
    if !state.isFirstRow { Ink.fill(NSRect(x: box.minX, y: box.minY, width: box.width, height: 1), line) }
    Ink.fill(NSRect(x: box.minX, y: box.minY, width: 1, height: box.height), line)
    if !state.isTyping { score(shown, waiting, colour, in: box, isShort: state.isShort) }
    // Graded and not returned: the words' colour as a dashed line, and no wash.
    if waiting.draft { Ink.dashes(round: box.insetBy(dx: 4, dy: 4), radius: 6, colour) }
    if !state.isTyping { corners(waiting, in: box, isWarned: shown.outOfRange) }
    if shown.outOfRange {
      Ink.outline(box, Ink.colour(Look.late))
      Ink.words("⚠", Ink.Pen(size: 12, weight: .regular), Ink.colour(Look.late))
        .draw(at: NSPoint(x: box.maxX - 14, y: box.minY + 1))
    } else if state.isHovered {
      Ink.outline(box, Ink.colour(Look.active))
    }
  }

  private static func score(
    _ shown: Door.CellShown, _ waiting: Door.CellWaiting, _ colour: NSColor, in box: NSRect, isShort: Bool
  ) {
    if waiting.toGrade { return Marks.toGrade(in: box) }
    switch shown.kind {
    case .missing:
      return Marks.status(Shared.missingMark, in: box)
    case .excused:
      return Marks.status(Shared.excusedMark, in: box)
    case .none:
      return Ink.centre(Ink.words("—", text, colour), in: box)
    default:
      break
    }
    if shown.lines.count > 1 {
      // The level over its percent, so both fit the column.
      let (first, second) = (Ink.words(shown.lines[0], text, colour), Ink.words(shown.lines[1], small, colour))
      let (high, low) = ((text.size * 1.1).rounded(.up), (small.size * 1.1).rounded(.up))
      let top = box.midY - (high + low) / 2
      Ink.centre(first, in: NSRect(x: box.minX, y: top, width: box.width, height: high))
      Ink.centre(second, in: NSRect(x: box.minX, y: top + high, width: box.width, height: low))
    } else {
      // In a short window it sits higher, clear of an L or S.
      let isHigh = isShort && (shown.late || shown.separate)
      let line = NSRect(x: box.minX, y: box.minY + 2.5, width: box.width, height: text.size * 1.5)
      Ink.centre(Ink.words(shown.text, text, colour), in: isHigh ? line : box)
    }
    // L and S sit in the corner and take no width, so every column stays as wide as its title.
    Marks.after(
      late: shown.late, separate: shown.separate, topRight: NSPoint(x: box.maxX - 1, y: box.maxY - 15), side: 14,
      sides: 2)
  }

  private static func corners(_ waiting: Door.CellWaiting, in box: NSRect, isWarned: Bool) {
    let inset: CGFloat = waiting.draft ? 2 : 3
    if (waiting.cameIn?.photos ?? 0) > 0 {
      let right = isWarned ? 16 : inset
      let at = NSRect(x: box.maxX - right - 12, y: box.minY + inset, width: 12, height: 10)
      if waiting.draft { patch(at) }
      Ink.symbol("camera", size: 8, weight: .bold, Ink.colour(Look.active), in: at)
    }
    if waiting.revising {
      let at = NSRect(x: box.minX + inset, y: box.maxY - inset - 10, width: 11, height: 10)
      if waiting.draft { patch(at) }
      Ink.symbol("arrow.counterclockwise", size: 8, weight: .bold, Ink.colour(Look.text2), in: at)
    }
    if waiting.asked != nil {
      let dot = NSRect(x: box.minX + 4, y: box.minY + 4, width: 7, height: 7)
      Ink.colour(Look.surface).setFill()
      NSBezierPath(ovalIn: dot.insetBy(dx: -1.5, dy: -1.5)).fill()
      Ink.colour(Look.markQuestion).setFill()
      NSBezierPath(ovalIn: dot).fill()
    }
  }

  /// Clears the dashes behind a mark in a draft's corner.
  private static func patch(_ at: NSRect) {
    Ink.colour(Look.surface).setFill()
    NSBezierPath(roundedRect: at.insetBy(dx: -1, dy: -1), xRadius: 3, yRadius: 3).fill()
  }
}

/// The Class Average under a column, in either view.
@MainActor
enum GridAverages {
  private static let text = Ink.Pen(size: Look.textMd, weight: .bold)
  private static let mono = Ink.Pen(size: Look.textMd, weight: .bold, mono: true)
  private static let small = Ink.Pen(size: Look.textXs, weight: .semibold)

  static func draw(_ column: Rules.SheetColumn, in box: NSRect, starts: Bool, isLit: Bool) {
    let isRow = column.row != nil
    Ink.fill(box, Ink.colour(isLit ? Look.activeLight : Look.bg))
    let line = Ink.colour(isRow ? Look.dividerMedium : Look.dividerSubtle)
    for y in [box.minY, box.maxY - 1] { Ink.fill(NSRect(x: box.minX, y: y, width: box.width, height: 1), line) }
    if !isRow { Ink.fill(NSRect(x: box.minX, y: box.minY, width: 1, height: box.height), line) }
    if starts { Marks.parting(box) }
    let colour = Ink.levelWords(column.averageLevel)
    guard column.average.count > 1 else {
      return Ink.centre(Ink.words(column.average.first ?? "—", isRow ? mono : text, colour), in: box)
    }
    // A level over its percent, or points over their total.
    let (first, second) = (Ink.words(column.average[0], text, colour), Ink.words(column.average[1], small, colour))
    let (high, low) = ((text.size * 1.1).rounded(.up), (small.size * 1.1).rounded(.up))
    let top = box.midY - (high + low) / 2
    Ink.centre(first, in: NSRect(x: box.minX, y: top, width: box.width, height: high))
    Ink.centre(second, in: NSRect(x: box.minX, y: top + high, width: box.width, height: low))
  }
}
