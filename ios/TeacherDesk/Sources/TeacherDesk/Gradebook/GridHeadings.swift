import SwiftUI
import TeacherKit

/// The headings over Competencies: each assessment, and under it the competencies or criteria it is marked on. They are
/// as tall as the tallest needs, and the grid starts below that.
@MainActor
enum GridHeadings {
  private static let title = Ink.Pen(size: Look.textSm, weight: .semibold)
  private static let small = Ink.Pen(size: Look.text2xs, weight: .regular)
  private static let pill = Ink.Pen(size: Look.text2xs, weight: .bold)
  private static let badge = Ink.Pen(size: Look.text2xs, weight: .semibold, mono: true)
  private static let code = Ink.Pen(size: Look.textXs, weight: .semibold)
  private static let returns = Ink.Pen(size: Look.textXs, weight: .semibold)
  /// Return 3 Graded, under the details: how tall it is, and the room over it.
  private static let returnSize: (height: CGFloat, gap: CGFloat) = (22, 4)
  /// One line of a title, and the most it runs to.
  private static let titleLine: CGFloat = (Look.textSm * 1.25).rounded(.up)
  private static let titleLines = 2
  private static let sides: CGFloat = Look.space2
  private static let pillHeight: CGFloat = 19
  private static let badgeHeight: CGFloat = 17
  /// The row of codes: the line over them, their words, the room round them and the line of their colour under them.
  static let codes: CGFloat = 1 + 4 + 15 + 4 + 2
  /// The corner beside them holds Newest First over the two sorts, and one more line with the choice of rubric columns.
  private static let least: (plain: CGFloat, picker: CGFloat) = (98, 138)
  private static let wide: CGFloat = 0.04

  /// A category, a date or a badge beside an assessment's title.
  private struct Detail {
    enum Kind { case needs, category(Door.Pill), date, badge }
    let kind: Kind
    let text: String
    let width: CGFloat
    let height: CGFloat
  }

  static func height(_ pieces: [Rules.SheetPiece], hasPicker: Bool, edge: CGFloat) -> CGFloat {
    let tallest = pieces.map { top($0) }.max() ?? 0
    return max(hasPicker ? least.picker : least.plain, tallest + codes + edge)
  }

  private static func wrapped(_ text: String, _ colour: NSColor) -> NSAttributedString {
    let style = NSMutableParagraphStyle()
    style.alignment = .center
    style.lineBreakMode = .byWordWrapping
    style.minimumLineHeight = titleLine
    style.maximumLineHeight = titleLine
    return NSAttributedString(
      string: text, attributes: [.font: title.font, .foregroundColor: colour, .paragraphStyle: style])
  }

  /// How tall a title would be with all its lines.
  private static func tall(_ piece: Rules.SheetPiece) -> CGFloat {
    let room = NSSize(width: max(1, piece.width - sides * 2), height: .greatestFiniteMagnitude)
    return wrapped(piece.assessment.title, .labelColor)
      .boundingRect(with: room, options: .usesLineFragmentOrigin).height
  }

  /// How many lines a title takes in its heading: one or two.
  private static func lines(_ piece: Rules.SheetPiece) -> Int { tall(piece) > titleLine * 1.5 ? titleLines : 1 }

  static func isCut(_ piece: Rules.SheetPiece) -> Bool { tall(piece) > titleLine * (CGFloat(titleLines) + 0.5) }

  private static func details(_ piece: Rules.SheetPiece) -> [Detail] {
    var all: [Detail] = []
    let most = piece.width - sides * 2
    if !piece.needs.isEmpty {
      all.append(
        Detail(
          kind: .needs, text: piece.needs, width: min(most, Ink.pillWidth(piece.needs, pen: pill, sides: sides)),
          height: pillHeight))
    }
    if let category = piece.category {
      let width = min(most, Ink.pillWidth(category.name, pen: pill, sides: sides))
      all.append(Detail(kind: .category(category.pill), text: category.name, width: width, height: pillHeight))
    }
    if !piece.assessment.assignedShort.isEmpty {
      let day = piece.assessment.assignedShort
      all.append(Detail(kind: .date, text: day, width: Ink.width(day, small), height: Ink.line(small)))
    }
    for words in piece.badges {
      let width = Ink.pillWidth(words, pen: badge, sides: Look.space1, spread: wide)
      all.append(Detail(kind: .badge, text: words, width: width, height: badgeHeight))
    }
    return all
  }

  /// The details a line at a time, as they wrap in the heading's width: 4 px between two, 2 px between lines.
  private static func wrappedDetails(_ piece: Rules.SheetPiece) -> [[Detail]] {
    let room = piece.width - sides * 2
    var lines: [[Detail]] = []
    var used: CGFloat = 0
    for detail in details(piece) {
      if let last = lines.indices.last, used + 4 + detail.width <= room {
        lines[last].append(detail)
        used += 4 + detail.width
      } else {
        lines.append([detail])
        used = detail.width
      }
    }
    return lines
  }

  /// How far down an assessment's title and details reach, from the top of its heading.
  private static func wordsEnd(_ piece: Rules.SheetPiece) -> CGFloat {
    let under = wrappedDetails(piece).map { $0.map(\.height).max() ?? 0 }
    let details = under.reduce(0, +) + CGFloat(max(0, under.count - 1)) * 2
    return Look.space2 + CGFloat(lines(piece)) * titleLine + (under.isEmpty ? 0 : 2 + details)
  }

  /// The height of an assessment's own part, over its codes.
  private static func top(_ piece: Rules.SheetPiece) -> CGFloat {
    let button = piece.returns.isEmpty ? 0 : returnSize.gap + returnSize.height
    return wordsEnd(piece) + button + Look.space1
  }

  /// Where Return 3 Graded is, from the top left of its assessment's heading. It reaches 4 px into the heading's
  /// padding, so its words fit the narrowest one on a line. Nil with nothing to return.
  private static func returnBox(_ piece: Rules.SheetPiece) -> NSRect? {
    guard !piece.returns.isEmpty else { return nil }
    let width = min(piece.width - sides * 2 + 8, Ink.width(piece.returns, returns) + Look.space2 * 2).rounded(.up)
    let y = wordsEnd(piece) + returnSize.gap
    return NSRect(x: ((piece.width - width) / 2).rounded(), y: y, width: width, height: returnSize.height)
  }

  /// Where the Return button of the assessment at `at` is among the headings. Nil with nothing to return.
  static func returnBox(_ shown: GridShown, at: Int) -> NSRect? {
    guard shown.sheet.pieces.indices.contains(at), let left = shown.sheet.pieces[at].columns.first?.left
    else { return nil }
    return returnBox(shown.sheet.pieces[at])?.offsetBy(dx: left, dy: 0)
  }

  /// Draws the headings that cross `dirty`, with the column and the Return button the pointer is on lit.
  static func draw(_ shown: GridShown, _ marks: GridMarks, in bounds: NSRect, dirty: NSRect) {
    Ink.fill(dirty, Ink.colour(Look.bg))
    let layout = shown.layout
    var first = 0
    for (at, piece) in shown.sheet.pieces.enumerated() {
      defer { first += piece.columns.count }
      guard let left = piece.columns.first?.left, left < dirty.maxX, left + piece.width > dirty.minX else { continue }
      let codesTop = layout.head - 2 - codes
      drawTop(piece, in: NSRect(x: left, y: 0, width: piece.width, height: codesTop), isLit: marks.onTitle == at)
      if let button = returnBox(shown, at: at) { drawReturn(piece.returns, in: button, isLit: marks.onReturn == at) }
      for (within, column) in piece.columns.enumerated() {
        guard let row = column.row else { continue }
        let box = NSRect(x: column.left, y: codesTop, width: column.width, height: codes)
        drawCode(row, in: box, isLit: marks.hoverColumn == first + within)
      }
    }
    Ink.fill(NSRect(x: dirty.minX, y: bounds.maxY - 2, width: dirty.width, height: 2), Ink.colour(Look.border))
  }

  private static func drawTop(_ piece: Rules.SheetPiece, in box: NSRect, isLit: Bool) {
    let border = Ink.colour(Look.border)
    Ink.fill(NSRect(x: box.maxX - 1, y: box.minY, width: 1, height: box.height), border)
    let count = lines(piece)
    let words = NSRect(
      x: box.minX + sides, y: box.minY + Look.space2, width: box.width - sides * 2,
      height: CGFloat(count) * titleLine)
    wrapped(piece.assessment.title, Ink.colour(isLit ? Look.active : Look.text))
      .draw(with: words, options: [.usesLineFragmentOrigin, .truncatesLastVisibleLine])
    var y = words.maxY + 2
    for line in wrappedDetails(piece) {
      let height = line.map(\.height).max() ?? 0
      let width = line.reduce(0) { $0 + $1.width } + CGFloat(line.count - 1) * 4
      var x = box.midX - width / 2
      for detail in line {
        draw(detail, at: NSPoint(x: x, y: y + (height - detail.height) / 2))
        x += detail.width + 4
      }
      y += height + 2
    }
    let stripe = Ink.given(piece.assessment.colour) ?? border
    Ink.fill(NSRect(x: box.minX, y: box.maxY - 3, width: box.width, height: 3), stripe)
  }

  /// Return 3 Graded: a filled pill, darker under the pointer.
  private static func drawReturn(_ words: String, in box: NSRect, isLit: Bool) {
    Ink.colour(isLit ? Look.btnHoverBlue : Look.activeFill).setFill()
    NSBezierPath(roundedRect: box, xRadius: box.height / 2, yRadius: box.height / 2).fill()
    let text = Ink.words(words, returns, Ink.colour(Look.onFill))
    let room = box.insetBy(dx: Look.space2, dy: 0)
    if text.size().width <= room.width + 1 { Ink.centre(text, in: box) } else { Ink.lead(text, in: room) }
  }

  private static func draw(_ detail: Detail, at: NSPoint) {
    let box = NSRect(x: at.x, y: at.y, width: detail.width, height: detail.height)
    switch detail.kind {
    case .needs:
      filled(detail, box, fill: Ink.colour(Look.score2Bg), words: Ink.colour(Look.mark2Words), radius: Look.radius)
    case .category(let look):
      let fill = Ink.given(look.fill) ?? Ink.colour(Look.surface2)
      filled(detail, box, fill: fill, words: Ink.given(look.words) ?? Ink.colour(Look.text), radius: Look.radius)
    case .date:
      Ink.words(detail.text, small, Ink.colour(Look.text3)).draw(at: at)
    case .badge:
      let active = Ink.colour(Look.active)
      active.withAlphaComponent(0.1).setFill()
      NSBezierPath(roundedRect: box, xRadius: 8, yRadius: 8).fill()
      Ink.centre(Ink.words(detail.text, badge, active, spread: wide), in: box)
    }
  }

  private static func filled(_ detail: Detail, _ box: NSRect, fill: NSColor, words: NSColor, radius: CGFloat) {
    fill.setFill()
    NSBezierPath(roundedRect: box, xRadius: radius, yRadius: radius).fill()
    Ink.lead(Ink.words(detail.text, pill, words), in: box.insetBy(dx: sides, dy: 0))
  }

  /// One competency's or criterion's code, in its colour, with the line of that colour under it.
  private static func drawCode(_ row: Door.Column, in box: NSRect, isLit: Bool) {
    let colour = Ink.given(row.colour) ?? Ink.colour(Look.text2)
    Ink.fill(box, Ink.colour(isLit ? Look.activeLight : Look.surface))
    Ink.fill(NSRect(x: box.minX, y: box.minY, width: box.width, height: 1), Ink.colour(Look.border))
    Ink.fill(NSRect(x: box.maxX - 0.5, y: box.minY, width: 0.5, height: box.height), Ink.colour(Look.dividerSubtle))
    Ink.fill(NSRect(x: box.minX, y: box.maxY - 2, width: box.width, height: 2), colour)
    // A code is set in capitals, spaced out; a name, or a long code, as it is written.
    let isSpread = row.isCode && row.name.count <= 5
    let text = row.isCode ? row.name.uppercased() : row.name
    let words = Ink.words(text, code, colour, spread: isSpread ? wide : 0)
    let room = NSRect(x: box.minX + 2, y: box.minY + 1, width: box.width - 4, height: box.height - 3)
    if words.size().width <= room.width { Ink.centre(words, in: room) } else { Ink.lead(words, in: room) }
  }
}
