import AppKit
import TeacherKit

/// An edge of the grid that drags: the right side of the names, or the foot of the slanted titles. The arrow keys move it
/// too, and a double-click fits it to the class again (web/EdgeHandle.tsx).
final class GridEdge: NSView {
  let edge: GradebookModel.Edge
  /// The names' width, or the titles' height, as it is.
  var size: CGFloat = 0
  /// While it is dragged.
  var onMove: (Double) -> Void = { _ in }
  /// Let go of. Nil fits it again.
  var onKeep: (Double?) -> Void = { _ in }
  var onStep: (Double) -> Void = { _ in }

  /// How far an arrow key moves it.
  private static let step = 8.0
  private var isPointedAt = false { didSet { needsDisplay = true } }
  /// How far its foot or side was from the pointer that pressed it.
  private var held: CGFloat? { didSet { needsDisplay = true } }
  private var hasMoved = false

  init(_ edge: GradebookModel.Edge) {
    self.edge = edge
    super.init(frame: .zero)
    let isNames = edge == .names
    toolTip = isNames ? Rules.GradebookLabels.namesWidthTip : nil
    focusRingType = .none
    setAccessibilityElement(true)
    setAccessibilityRole(.splitter)
    setAccessibilityOrientation(isNames ? .vertical : .horizontal)
    setAccessibilityLabel(isNames ? Rules.GradebookLabels.namesWidth : Rules.GradebookLabels.titlesHeight)
    let watched: NSTrackingArea.Options = [.mouseEnteredAndExited, .activeInKeyWindow, .inVisibleRect]
    addTrackingArea(NSTrackingArea(rect: .zero, options: watched, owner: self))
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) { nil }

  override func draw(_ dirty: NSRect) {
    guard isPointedAt || held != nil || window?.firstResponder === self else { return }
    Ink.colour(Look.active).withAlphaComponent(0.3).setFill()
    bounds.fill(using: .sourceOver)
  }

  // MARK: The pointer

  override func resetCursorRects() {
    addCursorRect(bounds, cursor: edge == .names ? .columnResize : .rowResize)
  }

  override func mouseEntered(with event: NSEvent) { isPointedAt = true }
  override func mouseExited(with event: NSEvent) { isPointedAt = false }

  /// Across for the names, and down for the titles.
  private func place(_ event: NSEvent) -> CGFloat {
    edge == .names ? event.locationInWindow.x : -event.locationInWindow.y
  }

  override func mouseDown(with event: NSEvent) {
    if event.clickCount == 2 { onKeep(nil) } else { (held, hasMoved) = (size - place(event), false) }
  }

  override func mouseDragged(with event: NSEvent) {
    guard let held else { return }
    hasMoved = true
    onMove(held + place(event))
  }

  /// A press that goes nowhere keeps nothing.
  override func mouseUp(with event: NSEvent) {
    if let held, hasMoved { onKeep(held + place(event)) }
    held = nil
  }

  // MARK: The keyboard

  /// Tab stops here when the Mac is set to move through every control. A drag leaves the keyboard where it was.
  override var acceptsFirstResponder: Bool { !NSApp.isClicking }
  override var canBecomeKeyView: Bool { super.canBecomeKeyView && NSApp.isFullKeyboardAccessEnabled }

  override func becomeFirstResponder() -> Bool {
    needsDisplay = true
    return super.becomeFirstResponder()
  }

  override func resignFirstResponder() -> Bool {
    needsDisplay = true
    return super.resignFirstResponder()
  }

  override func keyDown(with event: NSEvent) {
    let (less, more) = edge == .names ? ("ArrowLeft", "ArrowRight") : ("ArrowUp", "ArrowDown")
    switch GridKey(event)?.name {
    case less: onStep(-Self.step)
    case more: onStep(Self.step)
    default: super.keyDown(with: event)
    }
  }

  override func accessibilityValue() -> Any? { size }

  override func accessibilityPerformIncrement() -> Bool {
    onStep(Self.step)
    return true
  }

  override func accessibilityPerformDecrement() -> Bool {
    onStep(-Self.step)
    return true
  }
}

extension NSApplication {
  /// A press of the mouse is being answered: what it is on has no need of the keyboard.
  var isClicking: Bool { currentEvent?.type == .leftMouseDown }
}

/// Moving an edge. How far each goes is the page rules' to say (model/gridSize.ts, `sizesOf`), and where it is left is
/// kept with the teacher's account, so it is there in both views and on the web.
extension GradebookModel {
  enum Edge { case names, titles }

  /// The grid follows the pointer.
  func drag(_ edge: Edge, to size: Double, _ desk: Desk) {
    isDragging = true
    inTurn { [self] in await put(edge, at: size, desk) }
  }

  /// Nil fits it to the class again.
  func keep(_ edge: Edge, at size: Double?, _ desk: Desk) {
    inTurn { [self] in await settle(edge, at: size, desk) }
  }

  func step(_ edge: Edge, by step: Double, _ desk: Desk) {
    inTurn { [self] in
      if let layout = shown?.layout { await settle(edge, at: layout.size(edge) + step, desk) }
    }
  }

  private func put(_ edge: Edge, at size: Double?, _ desk: Desk) async {
    leaveBox()
    // To the page rules 0 is no size.
    let size = size.map { max(1, $0) }
    if edge == .names { kept.names = size } else { kept.titles = size }
    await fit(desk)
  }

  private func settle(_ edge: Edge, at size: Double?, _ desk: Desk) async {
    isDragging = false
    await put(edge, at: size, desk)
    guard let layout = shown?.layout else { return }
    let size = size == nil ? nil : Double(layout.size(edge))
    if edge == .names {
      try? await desk.door.setNamesWidth(size)
    } else {
      try? await desk.door.setTitlesHeight(size)
    }
  }
}

extension GridLayout {
  func size(_ edge: GradebookModel.Edge) -> CGFloat { edge == .names ? names : titles }
}

extension GridScroll {
  /// Puts each edge over the line it moves. Upright headings, in Competencies, are as tall as they need.
  func placeEdges() {
    let (layout, seen) = (shown.layout, contentView.frame)
    for edge in edges { edge.size = layout.size(edge.edge) }
    edges[0].frame = NSRect(x: layout.names - 5, y: seen.minY, width: 8, height: seen.height)
    edges[1].frame = NSRect(
      x: layout.names, y: isFlipped ? layout.titles - 6 : bounds.height - layout.titles,
      width: seen.width - layout.names, height: 6)
    edges[1].isHidden = !layout.isScores
  }
}
