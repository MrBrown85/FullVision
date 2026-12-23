import AppKit
import SwiftUI
import TeacherKit

/// A name in the grid.
struct NamedRow: Equatable {
  let row: Int
  let id: Door.StudentId
  let name: String
}

struct NameSaid: Equatable {
  let name: NamedRow
  let card: Rules.NameCardShown
}

/// The card on a student's name: after the pointer has rested on it, or at once when a key chooses it
/// (web/useNameCard.ts).
final class NameCards: HoverCard<NamedRow, NameSaid> {
  /// A key is moving through the grid: a name it lands on shows its card. A click that chooses a name shows none.
  var byKey = false

  /// A row that gets another student under a still pointer opens nothing.
  override func rest(on name: NamedRow?) {
    if name?.row != resting?.row { super.rest(on: name) }
  }

  /// Another cell is chosen: the card goes. A name a key chose shows its own at once.
  func chose(_ name: NamedRow?) {
    close()
    if byKey, let name { open(name) }
  }

  /// The sheet changed under the card: it says what is true now, or goes if its student has left that row.
  func changed(_ at: (Int) -> NamedRow?) {
    guard let name = shown?.name else { return }
    if at(name.row) == name { open(name) } else { close() }
  }
}

/// The card's own small window, as a tooltip has on the Mac: it takes no clicks and no keyboard, and can lie past the
/// edge of the window it belongs to.
@MainActor
final class CardPanel {
  private static let gap: CGFloat = 4
  private static let headingGap: CGFloat = 6
  private static let edge: CGFloat = 8
  private var panel: NSPanel?

  /// Shows a card no wider than `width`, where `origin` puts one of its size.
  func show(_ card: some View, within width: CGFloat, over window: NSWindow, at origin: (NSSize) -> NSPoint) {
    let host = NSHostingController(rootView: card)
    let size = host.sizeThatFits(in: NSSize(width: width, height: .greatestFiniteMagnitude))
    let panel = self.panel ?? Self.made()
    self.panel = panel
    panel.appearance = window.effectiveAppearance
    panel.contentView = host.view
    panel.setFrame(NSRect(origin: origin(size), size: size), display: true)
    if panel.parent == nil { window.addChildWindow(panel, ordered: .above) }
  }

  func hide() {
    guard let panel else { return }
    panel.parent?.removeChildWindow(panel)
    panel.orderOut(nil)
  }

  private static func made() -> NSPanel {
    let panel = NSPanel(
      contentRect: .zero, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: true)
    (panel.isOpaque, panel.backgroundColor, panel.hasShadow) = (false, .clear, true)
    (panel.ignoresMouseEvents, panel.isReleasedWhenClosed) = (true, false)
    return panel
  }

  /// Under the name, or over it where there is no room below, and always on the screen (web/NameCard.tsx, `placeAt`).
  /// On the screen up is up, so under the name is a smaller y.
  static func origin(_ size: NSSize, by name: NSRect, in screen: NSRect) -> NSPoint {
    let lowest = screen.minY + edge
    let under = name.minY - gap - size.height
    let over = min(name.maxY + gap, screen.maxY - edge - size.height)
    return NSPoint(x: name.minX + edge, y: under >= lowest ? under : max(over, lowest))
  }

  /// Centred over an average, which is at the foot of the grid, or under it where there is no room, and inside the
  /// window (web/AverageCard.tsx, `place`).
  static func centred(_ size: NSSize, over cell: NSRect, in window: NSRect) -> NSPoint {
    let over = cell.maxY + headingGap
    let hasRoom = over + size.height <= window.maxY - edge
    let under = centred(size, under: cell, in: window)
    return NSPoint(x: under.x, y: hasRoom ? over : under.y)
  }

  /// Centred under a heading, and inside the window (ui/HoverCard.tsx, `centredAt`).
  static func centred(_ size: NSSize, under heading: NSRect, in window: NSRect) -> NSPoint {
    let most = window.maxX - edge - size.width
    let under = heading.minY - headingGap - size.height
    let left = max(window.minX + edge, min(heading.midX - size.width / 2, most))
    return NSPoint(x: left, y: max(under, window.minY + edge))
  }
}
