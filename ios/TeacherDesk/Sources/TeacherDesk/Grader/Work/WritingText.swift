import AppKit
import SwiftUI
import TeacherKit

/// A student's writing as the Mac's own text: it can be selected, copied, read aloud and looked up. Places in it are
/// counted as the rules count them, a character as one however it is kept.
struct WrittenWords {
  private struct Run {
    let start: Int
    let text: String
    let range: NSRange
  }

  let text = NSMutableAttributedString()
  private var runs: [Run] = []
  private let zoom: Double

  init(_ blocks: [Door.WritingBlock], zoom: Double) {
    self.zoom = zoom
    for block in blocks { add(block) }
  }

  private mutating func add(_ block: Door.WritingBlock) {
    switch block.kind {
    case .p: add(block.lines.first, Self.style(after: 10 * zoom))
    case .h1: add(block.lines.first, Self.style(after: 10 * zoom), size: 24, isHeading: true)
    case .h2: add(block.lines.first, Self.style(after: 10 * zoom), size: 19, isHeading: true)
    case .ul, .ol:
      for (at, line) in block.lines.enumerated() {
        let mark = block.kind == .ul ? "•" : "\(Self.number(at, in: block.lines))."
        let style = Self.style(after: (at == block.lines.count - 1 ? 10 : 4) * zoom)
        let left = (8 + 22 * line.depth) * zoom
        (style.firstLineHeadIndent, style.headIndent) = (left, left + 22 * zoom)
        style.tabStops = [NSTextTab(textAlignment: .left, location: left + 22 * zoom)]
        text.append(NSAttributedString(string: mark + "\t", attributes: [.font: font(16)]))
        add(line, style, from: text.length - mark.utf16.count - 1)
      }
    case .table: add(table: block.rows)
    }
  }

  private mutating func add(table rows: [[Door.WritingLine]]) {
    let table = NSTextTable()
    table.numberOfColumns = rows.map(\.count).max() ?? 1
    table.collapsesBorders = true
    for (row, cells) in rows.enumerated() {
      for (column, line) in cells.enumerated() {
        let cell = NSTextTableBlock(table: table, startingRow: row, rowSpan: 1, startingColumn: column, columnSpan: 1)
        cell.setBorderColor(.gray)
        cell.setWidth(0.5, type: .absoluteValueType, for: .border)
        cell.setWidth(8 * zoom, type: .absoluteValueType, for: .padding)
        let style = Self.style(after: 0)
        style.textBlocks = [cell]
        add(line, style)
      }
    }
  }

  private static func style(after: Double) -> NSMutableParagraphStyle {
    let style = NSMutableParagraphStyle()
    (style.lineHeightMultiple, style.paragraphSpacing) = (1.25, after)
    return style
  }

  /// `from`: where its paragraph starts, with what is before its words.
  private mutating func add(
    _ line: Door.WritingLine?, _ style: NSParagraphStyle, size: Double = 16, isHeading: Bool = false, from: Int? = nil
  ) {
    let start = from ?? text.length
    for run in line?.runs ?? [] {
      let at = NSRange(location: text.length, length: run.text.utf16.count)
      text.append(NSAttributedString(string: run.text, attributes: look(run, size, isHeading)))
      runs.append(Run(start: Int(run.start), text: run.text, range: at))
    }
    text.append(NSAttributedString(string: "\n", attributes: [.font: font(size)]))
    text.addAttributes(
      [.paragraphStyle: style], range: NSRange(location: start, length: text.length - start))
  }

  private func font(_ size: Double) -> NSFont { .systemFont(ofSize: size * zoom) }

  private func look(_ run: Door.WritingRun, _ size: Double, _ isHeading: Bool) -> [NSAttributedString.Key: Any] {
    let isRaised = run.raised != .none
    var font = font(isRaised ? size * 0.75 : size)
    if run.isBold || isHeading { font = NSFontManager.shared.convert(font, toHaveTrait: .boldFontMask) }
    if run.isItalic { font = NSFontManager.shared.convert(font, toHaveTrait: .italicFontMask) }
    var look: [NSAttributedString.Key: Any] = [.font: font, .foregroundColor: NSColor.black]
    // A link's words only: it is never one to follow.
    if run.isUnderlined || run.isLink { look[.underlineStyle] = NSUnderlineStyle.single.rawValue }
    switch run.raised {
    case .sup: look[.baselineOffset] = size * zoom * 0.35
    case .sub: look[.baselineOffset] = -size * zoom * 0.15
    case .none: break
    }
    if let colour = Self.highlight(run.highlight) { look[.backgroundColor] = colour }
    return look
  }

  /// A student's highlight, in today's own colours (shared/writing-marks.css).
  private static func highlight(_ colour: Door.WritingRun.Highlight) -> NSColor? {
    switch colour {
    case .y: NSColor(Look.colour("#fff176"))
    case .g: NSColor(Look.colour("#b9f6ca"))
    case .b: NSColor(Look.colour("#b3e5fc"))
    case .p: NSColor(Look.colour("#f8bbd0"))
    case .none: nil
    }
  }

  /// An item's number among those as deep as it, which start again under each item over them.
  private static func number(_ at: Int, in lines: [Door.WritingLine]) -> Int {
    let depth = lines[at].depth
    let before = lines[..<at].reversed().prefix { $0.depth >= depth }
    return before.count { $0.depth == depth } + 1
  }

  // MARK: Places

  /// Where words are in the text. Nil for none.
  func range(from: Int, to: Int) -> NSRange? {
    let ranges = runs.compactMap { run -> NSRange? in
      let letters = run.text.unicodeScalars
      let (start, end) = (max(from, run.start), min(to, run.start + letters.count))
      guard start < end else { return nil }
      let units = { (count: Int) in String(String.UnicodeScalarView(letters.prefix(count))).utf16.count }
      let (first, last) = (units(start - run.start), units(end - run.start))
      return NSRange(location: run.range.location + first, length: last - first)
    }
    guard let first = ranges.first else { return nil }
    return ranges.dropFirst().reduce(first, NSUnionRange)
  }

  /// How far into the writing's words a place in the text is.
  func place(of at: Int) -> Int? {
    guard let run = runs.first(where: { NSLocationInRange(at, $0.range) || at == NSMaxRange($0.range) }) else {
      return nil
    }
    return run.start + letters(run, upTo: at - run.range.location)
  }

  private func letters(_ run: Run, upTo units: Int) -> Int {
    String(decoding: Array(run.text.utf16.prefix(units)), as: UTF16.self).unicodeScalars.count
  }

  /// How far into them a selection reaches. Nil for none of them.
  func places(of range: NSRange) -> Range<Int>? {
    let places = runs.compactMap { run -> Range<Int>? in
      let here = NSIntersectionRange(range, run.range)
      guard here.length > 0 else { return nil }
      let from = here.location - run.range.location
      return (run.start + letters(run, upTo: from))..<(run.start + letters(run, upTo: from + here.length))
    }
    guard let first = places.first, let last = places.last else { return nil }
    return first.lowerBound..<last.upperBound
  }
}

/// The words on their sheet, with those that have comments outlined and numbered. An outline and not a fill, so a
/// student's own highlight still shows.
struct WritingText: NSViewRepresentable {
  let words: WrittenWords
  let pins: WritingPins
  let takesPins: Bool
  let look: WorkLook
  let isPicking: Bool
  /// Where each comment's words start, from the top of the sheet.
  let placed: ([Door.PinId: Double]) -> Void

  func makeNSView(context: Context) -> WritingTextView { WritingTextView() }

  func updateNSView(_ view: WritingTextView, context: Context) {
    view.show(self, cards: pins.cards, picked: pins.picked)
    view.placed = placed
    look.selecting[pins.id] = { [weak view] in view?.pinSelected() ?? false }
  }

  func sizeThatFits(_ size: ProposedViewSize, nsView: WritingTextView, context: Context) -> CGSize? {
    guard let width = size.width, width.isFinite, width > 0 else { return nil }
    return CGSize(width: width, height: nsView.height(at: width))
  }
}

final class WritingTextView: NSTextView {
  private var words: WrittenWords?
  private(set) var pins: WritingPins?
  private var cards: [Rules.PinCard] = []
  private var picked: Rules.Passage?
  private var (takesPins, isPicking) = (false, false)
  var placed: ([Door.PinId: Double]) -> Void = { _ in }
  private var wasPlaced: [Door.PinId: Double] = [:]
  /// Comment, by the words selected.
  private var button: NSButton?

  init() {
    let (storage, layout) = (NSTextStorage(), NSLayoutManager())
    let container = NSTextContainer(size: NSSize(width: 100, height: CGFloat.greatestFiniteMagnitude))
    container.lineFragmentPadding = 0
    storage.addLayoutManager(layout)
    layout.addTextContainer(container)
    super.init(frame: .zero, textContainer: container)
    (isEditable, isSelectable, drawsBackground, isRichText) = (false, true, false, true)
    (isVerticallyResizable, isHorizontallyResizable) = (false, false)
    container.widthTracksTextView = true
    textContainerInset = .zero
    setAccessibilityLabel(Rules.GraderLabels.writing)
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) { nil }

  func height(at width: CGFloat) -> CGFloat {
    guard let layoutManager, let textContainer else { return 0 }
    if textContainer.size.width != width {
      textContainer.size = NSSize(width: width, height: .greatestFiniteMagnitude)
    }
    layoutManager.ensureLayout(for: textContainer)
    return ceil(layoutManager.usedRect(for: textContainer).height)
  }

  func show(_ given: WritingText, cards: [Rules.PinCard], picked: Rules.Passage?) {
    if words?.text !== given.words.text {
      words = given.words
      textStorage?.setAttributedString(given.words.text)
    }
    (pins, takesPins, isPicking) = (given.pins, given.takesPins, given.isPicking && given.takesPins)
    (self.cards, self.picked) = (cards, picked)
    needsDisplay = true
    window?.invalidateCursorRects(for: self)
    showButton()
    DispatchQueue.main.async { [weak self] in self?.tellPlaces() }
  }

  override func layout() {
    super.layout()
    tellPlaces()
  }

  private func tellPlaces() {
    let now = cards.reduce(into: [:]) { places, card in
      places[card.id] = lines(card.start, card.end).first.map { Double($0.minY) } ?? 0
    }
    guard now != wasPlaced else { return }
    wasPlaced = now
    placed(now)
  }

  /// The boxes round some words, a line at a time.
  private func lines(_ start: Double, _ end: Double) -> [NSRect] {
    guard let range = words?.range(from: Int(start), to: Int(end)), let layoutManager, let textContainer else {
      return []
    }
    let glyphs = layoutManager.glyphRange(forCharacterRange: range, actualCharacterRange: nil)
    var boxes: [NSRect] = []
    layoutManager.enumerateEnclosingRects(
      forGlyphRange: glyphs, withinSelectedGlyphRange: NSRange(location: NSNotFound, length: 0), in: textContainer
    ) { box, _ in boxes.append(box) }
    return boxes
  }

  override func draw(_ dirty: NSRect) {
    super.draw(dirty)
    let edge = NSColor(Look.amberText)
    for card in cards {
      let boxes = lines(card.start, card.end)
      edge.setStroke()
      for box in boxes {
        let path = NSBezierPath(roundedRect: box.insetBy(dx: -1, dy: 1), xRadius: 2, yRadius: 2)
        path.lineWidth = card.isLit ? 3 : 2
        path.stroke()
      }
      if let last = boxes.last { number(Int(card.number), at: NSPoint(x: last.maxX, y: last.minY), edge) }
    }
    if isPicking, let picked {
      NSColor(Look.active).withAlphaComponent(0.18).setFill()
      for box in lines(picked.start, picked.end) { box.fill(using: .sourceOver) }
    }
  }

  private func number(_ number: Int, at point: NSPoint, _ colour: NSColor) {
    let look: [NSAttributedString.Key: Any] = [
      .font: NSFont.systemFont(ofSize: 10, weight: .bold), .foregroundColor: NSColor.white,
    ]
    let words = NSAttributedString(string: String(number), attributes: look)
    let size = words.size()
    let pill = NSRect(x: point.x - 6, y: point.y - 5, width: max(14, size.width + 6), height: 14)
    colour.setFill()
    NSBezierPath(roundedRect: pill, xRadius: 7, yRadius: 7).fill()
    words.draw(at: NSPoint(x: pill.midX - size.width / 2, y: pill.midY - size.height / 2))
  }

  // MARK: The pointer

  override func updateTrackingAreas() {
    super.updateTrackingAreas()
    for area in trackingAreas where area.owner === self && area.userInfo?["picking"] != nil { removeTrackingArea(area) }
    addTrackingArea(
      NSTrackingArea(
        rect: .zero, options: [.mouseMoved, .mouseEnteredAndExited, .activeInKeyWindow, .inVisibleRect], owner: self,
        userInfo: ["picking": true]))
  }

  private func place(under event: NSEvent) -> Int? {
    guard let layoutManager, let textContainer else { return nil }
    let at = convert(event.locationInWindow, from: nil)
    let glyph = layoutManager.glyphIndex(for: at, in: textContainer)
    // Beside the last word of a line there is nothing to pin to.
    let box = layoutManager.boundingRect(forGlyphRange: NSRange(location: glyph, length: 1), in: textContainer)
    guard box.contains(at) else { return nil }
    return words?.place(of: layoutManager.characterIndexForGlyph(at: glyph))
  }

  override func mouseMoved(with event: NSEvent) {
    guard isPicking else { return super.mouseMoved(with: event) }
    pins?.point(at: place(under: event))
    NSCursor.pointingHand.set()
  }

  override func mouseExited(with event: NSEvent) {
    super.mouseExited(with: event)
    if isPicking { pins?.point(at: nil) }
  }

  override func mouseDown(with event: NSEvent) {
    if isPicking {
      if let picked { pins?.begin(picked) }
      return
    }
    super.mouseDown(with: event)
    // On a comment's words the comment lights up. Not at the end of a drag over them.
    guard selectedRange().length == 0, let at = place(under: event).map(Double.init) else { return }
    if let card = cards.last(where: { $0.start <= at && at < $0.end }) { pins?.press(card.id) }
  }

  // MARK: What is selected

  /// Pins to the words selected. False with none.
  func pinSelected() -> Bool {
    guard takesPins, let places = words?.places(of: selectedRange()) else { return false }
    setSelectedRange(NSRange(location: selectedRange().location, length: 0))
    pins?.pinSelected(from: places.lowerBound, to: places.upperBound)
    return true
  }

  override func setSelectedRange(_ range: NSRange, affinity: NSSelectionAffinity, stillSelecting isSelecting: Bool) {
    super.setSelectedRange(range, affinity: affinity, stillSelecting: isSelecting)
    if !isSelecting { showButton() }
  }

  /// By the end of the first line selected. There is none while a comment is being written.
  private func showButton() {
    let range = selectedRange()
    guard takesPins, !isPicking, pins?.isWriting != true, range.length > 0, let layoutManager, let textContainer,
      words?.places(of: range) != nil
    else {
      button?.removeFromSuperview()
      return button = nil
    }
    var first: NSRect?
    layoutManager.enumerateEnclosingRects(
      forGlyphRange: layoutManager.glyphRange(forCharacterRange: range, actualCharacterRange: nil),
      withinSelectedGlyphRange: NSRange(location: NSNotFound, length: 0), in: textContainer
    ) { box, stop in
      first = box
      stop.pointee = true
    }
    guard let first else { return }
    let shown = button ?? made()
    let size = shown.fittingSize
    let y = first.minY - size.height - 4
    shown.frame = NSRect(
      x: min(first.maxX, bounds.maxX - size.width), y: y < 0 ? first.maxY + 4 : y, width: size.width,
      height: size.height)
  }

  private func made() -> NSButton {
    let made = NSButton(title: Rules.GraderLabels.comment, target: self, action: #selector(pinPressed))
    made.image = NSImage(systemSymbolName: "text.bubble", accessibilityDescription: nil)
    (made.imagePosition, made.bezelStyle) = (.imageLeading, .rounded)
    made.setAccessibilityLabel(Rules.GraderLabels.commentOnWords)
    addSubview(made)
    button = made
    return made
  }

  @objc private func pinPressed() { _ = pinSelected() }
}
