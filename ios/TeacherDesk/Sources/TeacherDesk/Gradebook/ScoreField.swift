import AppKit
import TeacherKit

/// A key the grid was given, by the name the page rules know it by.
struct GridKey: Equatable {
  let name: String
  var shift = false
  /// It is repeating under a finger, which makes it no other key.
  var isHeld = false

  static func == (one: GridKey, other: GridKey) -> Bool { one.name == other.name && one.shift == other.shift }
}

/// Where a score is typed, over its cell. Return saves and goes down, Tab goes across, Escape leaves the score as it
/// was, and clicking away saves (web/ScoreBox.tsx). In Scores the number is typed straight into the cell, as a score
/// is set there, with no box round it; in Competencies on a line, with what the points come to as a % under it.
final class ScoreField: NSView, NSTextFieldDelegate {
  let open: OpenBox
  let text = NSTextField()
  /// "41.7%", under the line.
  private var percent: NSAttributedString?
  /// What points being typed would come to.
  private let percentOf: (String) async -> Door.PointsShown?
  /// The text, whether anyone typed it, and the key that ended it ("" for a click somewhere else).
  private let onEnd: (String, Bool, GridKey) -> Void
  private var isDone = false
  /// Nothing has been typed over the score it opened on, which is selected.
  private var isUntouched: Bool
  private var asks = 0

  /// What a number box takes.
  private static let taken = Set("0123456789.-+eE")
  private static let line = Ink.Pen(size: Look.textBase, weight: .bold, mono: true)
  private static let small = Ink.Pen(size: Look.textXs, weight: .semibold, mono: true)

  init(
    _ open: OpenBox, over cell: NSRect, percentOf: @escaping (String) async -> Door.PointsShown?,
    onEnd: @escaping (String, Bool, GridKey) -> Void
  ) {
    (self.open, self.percentOf, self.onEnd) = (open, percentOf, onEnd)
    isUntouched = open.box.selects
    super.init(frame: .zero)
    let hasPercent = open.box.hasPercent
    text.stringValue = open.box.text
    text.font = hasPercent ? Self.line.font : .systemFont(ofSize: Look.textSm, weight: .semibold)
    text.textColor = Ink.colour(Look.text)
    text.alignment = .center
    (text.isBordered, text.drawsBackground, text.focusRingType) = (false, false, .none)
    text.cell?.usesSingleLineMode = true
    text.cell?.isScrollable = true
    text.delegate = self
    text.setAccessibilityLabel(open.box.label)
    addSubview(text)
    lie(over: cell)
    if hasPercent { showPercent() }
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) { nil }

  override var isFlipped: Bool { true }

  /// Where the number is typed in Scores: the cell less four points a side, 24 high.
  private var box: NSRect {
    NSRect(x: 4, y: (bounds.height - 24) / 2, width: bounds.width - 8, height: 24)
  }

  /// Goes with its cell when the rows move.
  func lie(over cell: NSRect) {
    guard cell != frame else { return }
    frame = cell
    let high = text.intrinsicContentSize.height
    guard open.box.hasPercent else {
      text.frame = NSRect(x: box.minX, y: box.midY - high / 2, width: box.width, height: high)
      return
    }
    // The line, two points, then the %: together in the middle of the cell.
    let top = (bounds.height - (high + 1.5 + 2 + 12)) / 2
    text.frame = NSRect(x: bounds.midX - 24, y: top, width: 48, height: high)
  }

  /// In Scores there is nothing to draw: the cell and its outline show through.
  override func draw(_ dirty: NSRect) {
    guard open.box.hasPercent else { return }
    Ink.fill(NSRect(x: text.frame.minX, y: text.frame.maxY, width: 48, height: 1.5), Ink.colour(Look.active))
    if let percent {
      Ink.centre(percent, in: NSRect(x: 0, y: text.frame.maxY + 1.5 + 2, width: bounds.width, height: 12))
    }
  }

  /// Takes the keyboard as it opens, with the score selected when it opened on one.
  func takeKeyboard() {
    guard let window, window.makeFirstResponder(text), !open.box.selects else { return }
    text.currentEditor()?.selectedRange = NSRange(location: text.stringValue.utf16.count, length: 0)
  }

  /// A key pressed before the box had the keyboard: it is typed here, as it would have been.
  func take(_ key: GridKey) {
    switch key.name {
    case "Enter", "Tab", "Escape": end(key)
    case "Backspace", "Delete": type { String($0.dropLast()) }
    default:
      if key.name.count == 1, Self.taken.isSuperset(of: key.name) { type { $0 + key.name } }
    }
  }

  /// Types over the score while it is still selected, or after what has been typed.
  private func type(_ change: (String) -> String) {
    guard !isDone else { return }
    text.stringValue = change(isUntouched ? "" : text.stringValue)
    text.currentEditor()?.selectedRange = NSRange(location: text.stringValue.utf16.count, length: 0)
    changed()
  }

  private func changed() {
    isUntouched = false
    if open.box.hasPercent { showPercent() }
  }

  /// "80.0%", and "bonus" past full marks.
  private func showPercent() {
    asks += 1
    let (asked, typed) = (asks, text.stringValue)
    Task { [weak self] in
      guard let self else { return }
      let shown = await percentOf(typed)
      guard asked == asks else { return }
      let words = NSMutableAttributedString(
        attributedString: Ink.words(shown?.percent ?? "", Self.small, Ink.colour(Look.link)))
      if shown?.bonus == true {
        words.append(Ink.words(" " + Rules.GradebookLabels.bonusUnit, Self.small, Ink.colour(Look.text2)))
      }
      percent = words
      needsDisplay = true
    }
  }

  private func end(_ key: GridKey) {
    guard !isDone else { return }
    isDone = true
    text.isEditable = false
    onEnd(text.stringValue, !isUntouched, key)
  }

  /// Something else on the page was used, which on the Mac does not take the keyboard from the box.
  func leave() { end(GridKey(name: "")) }

  // MARK: The field's own keys

  func controlTextDidChange(_ notice: Notification) {
    let kept = text.stringValue.filter(Self.taken.contains)
    if kept != text.stringValue { text.stringValue = kept }
    changed()
  }

  func control(_ control: NSControl, textView: NSTextView, doCommandBy command: Selector) -> Bool {
    switch command {
    case #selector(insertNewline(_:)): end(GridKey(name: "Enter"))
    case #selector(insertTab(_:)): end(GridKey(name: "Tab"))
    case #selector(insertBacktab(_:)): end(GridKey(name: "Tab", shift: true))
    case #selector(cancelOperation(_:)): end(GridKey(name: "Escape"))
    default: return false
    }
    return true
  }

  /// Clicking away saves.
  func controlTextDidEndEditing(_ notice: Notification) { end(GridKey(name: "")) }
}

/// A few words under a cell, or over it: a refusal, or where there is no room below (web/CellTip.tsx).
final class TipBubble: NSView {
  let said: CellSaid
  private let words: NSAttributedString
  private static let gap: CGFloat = 6

  init(_ said: CellSaid) {
    self.said = said
    let lines = NSMutableParagraphStyle()
    (lines.minimumLineHeight, lines.maximumLineHeight) = (18, 18)
    words = NSAttributedString(
      string: said.words,
      attributes: [
        .font: NSFont.systemFont(ofSize: Look.textSm), .foregroundColor: Ink.colour(Look.surface),
        .paragraphStyle: lines, .baselineOffset: 1,
      ])
    let room = NSSize(width: 260 - 2 * Look.space3, height: .greatestFiniteMagnitude)
    let size = words.boundingRect(with: room, options: [.usesLineFragmentOrigin]).size
    super.init(
      frame: NSRect(
        x: 0, y: 0, width: ceil(size.width) + 2 * Look.space3, height: ceil(size.height) + 2 * Look.space2))
    wantsLayer = true
    shadow = NSShadow()
    layer?.shadowOpacity = 0.08
    layer?.shadowRadius = 6
    layer?.shadowOffset = CGSize(width: 0, height: -4)
    setAccessibilityElement(true)
    setAccessibilityRole(.staticText)
    setAccessibilityLabel(said.words)
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) { nil }

  override var isFlipped: Bool { true }

  /// It comes in softly, as Apple's own tips do, unless the Mac is set to reduce motion.
  func fadeIn() {
    guard !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion else { return }
    alphaValue = 0
    NSAnimationContext.runAnimationGroup { context in
      context.duration = Look.durationMicro
      animator().alphaValue = 1
    }
  }

  override func draw(_ dirty: NSRect) {
    Ink.colour(Look.text).setFill()
    NSBezierPath(roundedRect: bounds, xRadius: Look.radiusSm, yRadius: Look.radiusSm).fill()
    words.draw(
      with: bounds.insetBy(dx: Look.space3, dy: Look.space2), options: [.usesLineFragmentOrigin])
  }

  /// Where it goes: centred on its cell and kept inside `view`, under the cell when it is not a refusal and there is
  /// room, over it otherwise.
  func origin(by cell: NSRect, in view: NSRect) -> NSPoint {
    let most = view.maxX - frame.width - 8
    let left = max(view.minX + 8, min(cell.midX - frame.width / 2, most))
    let hasRoom = !said.isRefusal && cell.maxY + Self.gap + frame.height <= view.maxY
    return NSPoint(x: left, y: hasRoom ? cell.maxY + Self.gap : cell.minY - Self.gap - frame.height)
  }
}
