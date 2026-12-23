import SwiftUI

/// What the Gradebook's grid is drawn with: the house colours as AppKit's, the fonts, and words kept ready to draw. A
/// grid we draw ourselves draws a cell hundreds of times a second while it scrolls, so nothing here is made twice.
@MainActor
enum Ink {
  /// A font by size and weight. `mono` is the one a level and its points are set in.
  struct Pen: Hashable {
    let size: CGFloat
    let weight: NSFont.Weight
    var mono = false

    var font: NSFont {
      mono ? .monospacedSystemFont(ofSize: size, weight: weight) : .systemFont(ofSize: size, weight: weight)
    }
  }

  private struct Key: Hashable {
    let text: String
    let pen: Pen
    let colour: NSColor
    let spread: CGFloat
  }

  private static var kept: [Key: NSAttributedString] = [:]
  private static var colours: [Color: NSColor] = [:]
  private static var givens: [String: NSColor?] = [:]
  private static let cut: NSParagraphStyle = {
    let style = NSMutableParagraphStyle()
    style.lineBreakMode = .byTruncatingTail
    return style
  }()

  /// What is being drawn on.
  static var context: CGContext? {
    #if os(macOS)
      NSGraphicsContext.current?.cgContext
    #else
      UIGraphicsGetCurrentContext()
    #endif
  }

  /// One of the house colours (Look), by day and by night.
  static func colour(_ look: Color) -> NSColor {
    if let had = colours[look] { return had }
    let made = NSColor(look)
    colours[look] = made
    return made
  }

  static func level(_ level: Double) -> NSColor { colour(Look.mark(level)) }

  /// The wash behind a level in Scores. Nil for no level.
  static func tint(_ level: Double) -> NSColor? {
    switch level {
    case 1: colour(Look.mark1Tint)
    case 2: colour(Look.mark2Tint)
    case 3: colour(Look.mark3Tint)
    case 4: colour(Look.mark4Tint)
    default: nil
    }
  }

  /// A draft's words in Competencies, where its tile has no fill to read against.
  static func draftWords(_ level: Double) -> NSColor { colour(Look.markWords(level)) }

  /// A colour the door gives, as the web writes one: an assessment's, a category's, a competency's. Nil for none.
  static func given(_ css: String) -> NSColor? {
    if let had = givens[css] { return had }
    let made = Look.given(css)
    givens[css] = made
    return made
  }

  /// Leaves what is drawn in a box at 30% of its strength, over its background.
  static func dim(_ box: NSRect, over background: Color) {
    colour(background).withAlphaComponent(0.7).setFill()
    box.fill(using: .sourceOver)
  }

  /// Words ready to draw. `spread` is the room between letters, as a share of the size.
  static func words(_ text: String, _ pen: Pen, _ colour: NSColor, spread: CGFloat = 0) -> NSAttributedString {
    let key = Key(text: text, pen: pen, colour: colour, spread: spread)
    if let had = kept[key] { return had }
    if kept.count > 6000 { kept.removeAll(keepingCapacity: true) }
    let made = NSAttributedString(
      string: text,
      attributes: [.font: pen.font, .foregroundColor: colour, .kern: spread * pen.size, .paragraphStyle: cut])
    kept[key] = made
    return made
  }

  static func width(_ text: String, _ pen: Pen, spread: CGFloat = 0) -> CGFloat {
    words(text, pen, .labelColor, spread: spread).size().width.rounded(.up)
  }

  /// The height of a line of the font: what the web calls `line-height: normal`.
  static func line(_ pen: Pen) -> CGFloat {
    let font = pen.font
    return (font.ascender - font.descender + font.leading).rounded(.up)
  }

  /// Draws words with their middle at the middle of `box`.
  static func centre(_ words: NSAttributedString, in box: NSRect) {
    let size = words.size()
    words.draw(at: NSPoint(x: box.midX - size.width / 2, y: box.midY - size.height / 2))
  }

  /// Draws words from the left of `box`, on its middle line, cut short with … where they don't fit.
  static func lead(_ words: NSAttributedString, in box: NSRect) {
    let height = words.size().height
    let room = NSRect(x: box.minX, y: box.midY - height / 2, width: max(0, box.width), height: height)
    words.draw(with: room, options: [.usesLineFragmentOrigin, .truncatesLastVisibleLine])
  }

  /// A small filled mark with words on it: M, EXC, L and S, a tag, a badge. Gives back its size. `at` is its top left.
  @discardableResult
  static func pill(_ text: String, at: NSPoint, _ look: Pill) -> NSSize {
    let label = words(text, look.pen, look.words, spread: look.spread)
    let wide = max(look.least, label.size().width.rounded(.up) + look.sides * 2)
    let box = NSRect(origin: at, size: NSSize(width: wide, height: look.height))
    look.fill.setFill()
    NSBezierPath(roundedRect: box, xRadius: look.radius, yRadius: look.radius).fill()
    centre(label, in: box)
    return box.size
  }

  /// How a pill looks: its letters, its colours, the room at its sides and how tall it is.
  struct Pill {
    let pen: Pen
    let fill: NSColor
    let words: NSColor
    let sides: CGFloat
    let height: CGFloat
    var least: CGFloat = 0
    var radius: CGFloat = 4
    var spread: CGFloat = 0
  }

  static func pillWidth(_ text: String, pen: Pen, sides: CGFloat, least: CGFloat = 0, spread: CGFloat = 0) -> CGFloat {
    max(least, width(text, pen, spread: spread) + sides * 2)
  }

  /// One of Apple's symbols, in one colour, with its middle at the middle of `box`.
  static func symbol(_ name: String, size: CGFloat, weight: NSFont.Weight, _ colour: NSColor, in box: NSRect) {
    #if os(macOS)
      let look = NSImage.SymbolConfiguration(pointSize: size, weight: weight)
        .applying(NSImage.SymbolConfiguration(paletteColors: [colour]))
      let symbol = NSImage(systemSymbolName: name, accessibilityDescription: nil)?.withSymbolConfiguration(look)
    #else
      let look = UIImage.SymbolConfiguration(pointSize: size, weight: weight.symbolWeight())
      let symbol = UIImage(systemName: name, withConfiguration: look)?
        .withTintColor(colour, renderingMode: .alwaysOriginal)
    #endif
    guard let image = symbol else { return }
    let at = NSRect(
      x: box.midX - image.size.width / 2, y: box.midY - image.size.height / 2, width: image.size.width,
      height: image.size.height)
    #if os(macOS)
      image.draw(in: at, from: .zero, operation: .sourceOver, fraction: 1, respectFlipped: true, hints: nil)
    #else
      image.draw(in: at)
    #endif
  }

  /// A line of dashes round `box`: graded, and not returned.
  static func dashes(round box: NSRect, radius: CGFloat, _ colour: NSColor) {
    let path = NSBezierPath(roundedRect: box.insetBy(dx: 0.75, dy: 0.75), xRadius: radius, yRadius: radius)
    path.lineWidth = 1.5
    path.setLineDash([4, 3], count: 2, phase: 0)
    colour.setStroke()
    path.stroke()
  }

  /// A 2 px line round `box`, its outer edge `inset` inside it: the cell under the pointer, or one with a score out of
  /// range. At -1 it lies across the edge, as the chosen cell's does.
  static func outline(_ box: NSRect, _ colour: NSColor, inset: CGFloat = 0) {
    let path = NSBezierPath(rect: box.insetBy(dx: inset + 1, dy: inset + 1))
    path.lineWidth = 2
    colour.setStroke()
    path.stroke()
  }

  static func fill(_ box: NSRect, _ colour: NSColor) {
    colour.setFill()
    box.fill(using: .sourceOver)
  }
}
