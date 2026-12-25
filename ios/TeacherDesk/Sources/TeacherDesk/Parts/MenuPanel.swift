import AppKit
import SwiftUI

/// The window an open menu is drawn in. The page's window keeps the keyboard.
final class MenuPanel: NSPanel {
  /// Room for the shadow round the menu.
  static let edge: CGFloat = 24
  let board: MenuBoard
  private let size: NSSize

  init(_ board: MenuBoard, look: NSAppearance) {
    let view = MenuView(board)
    (self.board, size) = (board, view.fittingSize)
    super.init(
      contentRect: NSRect(origin: .zero, size: size), styleMask: [.borderless, .nonactivatingPanel],
      backing: .buffered, defer: false)
    (isOpaque, backgroundColor, hasShadow, isReleasedWhenClosed) = (false, .clear, false, false)
    (appearance, animationBehavior) = (look, .none)
    contentView = view
    // VoiceOver is on the system's own menu, which has these lines.
    setAccessibilityElement(false)
  }

  override var canBecomeKey: Bool { false }
  override var canBecomeMain: Bool { false }

  /// Under what opened it, 4 below, or above it where there is no room. Beside the line that opened it, if it is inside
  /// another menu.
  func place(at box: NSRect, beside: Bool, on screen: NSScreen?, over page: NSRect) {
    let (edge, gap) = (Self.edge, Look.space1)
    let room = screen?.visibleFrame ?? .infinite
    // Not past the page's right edge, as in a browser, unless the page is hardly wider than the menu.
    let right = page.maxX > box.minX ? min(room.maxX, page.maxX) : room.maxX
    let own = NSSize(width: size.width - 2 * edge, height: size.height - 2 * edge)
    var left = beside ? box.maxX + gap : box.minX
    var top = beside ? box.maxY + gap : box.minY - gap
    var height = own.height
    if beside {
      if left + own.width > right { left = box.minX - gap - own.width }
      if top - height < room.minY { top = min(room.maxY, room.minY + height) }
    } else {
      if left + own.width > right { left = box.maxX - own.width }
      // Its button can be behind the Dock.
      let foot = max(box.maxY + gap, room.minY)
      let (below, above) = (top - room.minY, room.maxY - foot)
      if height > below, above > below {
        height = min(height, above)
        top = foot + height
      }
    }
    height = min(height, top - room.minY)
    setFrame(
      NSRect(
        x: max(left, min(room.minX, box.minX)) - edge, y: top - height - edge, width: size.width,
        height: height + 2 * edge),
      display: true)
  }
}

/// The menu's view. It takes the pointer itself: a window without the keyboard hears nothing of it otherwise.
private final class MenuView: NSHostingView<MenuDrawing> {
  private let board: MenuBoard

  init(_ board: MenuBoard) {
    self.board = board
    super.init(rootView: MenuDrawing(board: board))
    sizingOptions = .intrinsicContentSize
    addTrackingArea(
      NSTrackingArea(
        rect: .zero, options: [.activeAlways, .inVisibleRect, .mouseMoved, .mouseEnteredAndExited], owner: self))
  }

  @available(*, unavailable) required init(rootView: MenuDrawing) { fatalError() }
  @available(*, unavailable) required init?(coder: NSCoder) { fatalError() }

  override func hitTest(_ point: NSPoint) -> NSView? {
    NSApp.currentEvent?.type == .scrollWheel ? super.hitTest(point) : self
  }
  override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
  override func mouseMoved(with event: NSEvent) { board.point(at: convert(event.locationInWindow, from: nil)) }
  override func mouseDragged(with event: NSEvent) { mouseMoved(with: event) }
  override func mouseExited(with event: NSEvent) { board.point(at: nil) }
  override func mouseDown(with event: NSEvent) { mouseMoved(with: event) }
  override func mouseUp(with event: NSEvent) {
    mouseMoved(with: event)
    board.press(board.lit)
  }
}

private struct MenuDrawing: View {
  let board: MenuBoard

  var body: some View {
    ScrollViewReader { scroll in
      ScrollView {
        VStack(alignment: .leading, spacing: 0) { ForEach(board.lines) { line in row(line) } }
          .padding(Look.space1)
          .frame(minWidth: board.isChoice ? 140 : 120)
          .fixedSize()
      }
      .scrollBounceBehavior(.basedOnSize)
      .onChange(of: board.reached) { _, now in if let now { scroll.scrollTo(now) } }
    }
    .clipShape(.rect(cornerRadius: Look.radiusSm))
    .onSurface(Look.radiusSm, Look.shadowMd, edge: Look.border)
    .padding(MenuPanel.edge)
    .font(.system(size: Look.textSm))
  }

  @ViewBuilder private func row(_ line: MenuLine) -> some View {
    switch line.kind {
    case .parting: Look.border.frame(height: 1).frame(maxWidth: .infinity).padding(.vertical, Look.space1)
    case .heading:
      Text(line.title).font(.system(size: Look.textXs, weight: .semibold)).foregroundStyle(Look.text2)
        .padding(.vertical, Look.space1).padding(.horizontal, board.isChoice ? Look.space2 : Look.space3)
    case .line:
      MenuRow(line: line, isLit: board.lit == line.id, isChoice: board.isChoice)
        .onGeometryChange(for: CGRect.self) {
          $0.frame(in: .global)
        } action: {
          board.places[line.id] = $0
        }
        .id(line.id)
    }
  }
}

private struct MenuRow: View {
  let line: MenuLine
  let isLit: Bool
  let isChoice: Bool

  var body: some View {
    HStack(spacing: Look.space2) {
      if let picture = line.item.image {
        Image(nsImage: picture).renderingMode(picture.isTemplate ? .template : .original).frame(minWidth: 16)
      }
      VStack(alignment: .leading, spacing: 2) {
        Text(line.title).fontWeight(isChoice ? line.isOn ? .semibold : .regular : .medium)
        if let under { AtMost(width: 260) { Text(under).font(.system(size: Look.textXs)).foregroundStyle(Look.text2) } }
      }
      Spacer(minLength: Look.space2)
      if let count = line.item.badge?.stringValue { Text(count).foregroundStyle(Look.text2).monospacedDigit() }
      if !keys.isEmpty { Text(keys).foregroundStyle(Look.text3) }
      if line.isOn { Text("✓").fontWeight(.semibold).foregroundStyle(Look.active) }
      if line.item.submenu != nil {
        Image(systemName: "chevron.right").font(.system(size: 9, weight: .semibold)).foregroundStyle(Look.text2)
      }
    }
    .foregroundStyle(line.isRed ? Look.priority : Look.text)
    .padding(.vertical, isChoice ? 6 : 7)
    .padding(.horizontal, isChoice ? Look.space2 : Look.space3)
    .background(
      isLit ? line.isRed ? Look.priorityLight : Look.overlayHover : .clear,
      in: .rect(cornerRadius: isChoice ? Look.radiusXs : 6)
    )
    .opacity(line.canPress ? 1 : 0.5)
  }

  /// What is under its name: the line's own, or why it can't be pressed.
  private var under: String? {
    let words = line.item.subtitle ?? (line.canPress ? nil : line.item.toolTip)
    return words?.isEmpty == false ? words : nil
  }

  /// The keys that do the same, as the Mac writes them.
  private var keys: String {
    let (key, held) = (line.item.keyEquivalent, line.item.keyEquivalentModifierMask)
    guard !key.isEmpty else { return "" }
    let marks: [(NSEvent.ModifierFlags, String)] = [(.control, "⌃"), (.option, "⌥"), (.shift, "⇧"), (.command, "⌘")]
    let named = ["\u{8}": "⌫", "\u{7F}": "⌫", "\r": "↩", "\u{1B}": "⎋", " ": "Space"]
    return marks.filter { held.contains($0.0) }.map(\.1).joined() + (named[key] ?? key.uppercased())
  }
}

/// As wide as its words, up to this, and as tall as they are once they wrap. A frame with a widest width counts one line.
private struct AtMost: Layout {
  let width: CGFloat

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    guard let words = subviews.first else { return .zero }
    return words.sizeThatFits(ProposedViewSize(width: min(words.sizeThatFits(.unspecified).width, width), height: nil))
  }

  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
    subviews.first?.place(at: bounds.origin, proposal: ProposedViewSize(bounds.size))
  }
}
