import AppKit
import SwiftUI
import TeacherKit

/// When the card on a student's name shows: after the pointer has rested on the name, or at once when a key chooses
/// it. A menu, Escape, or the pointer leaving puts it away (web/useNameCard.ts).
@MainActor
final class NameCards {
  /// A name in the grid.
  struct Name: Equatable {
    let row: Int
    let id: Door.StudentId
    let name: String
  }

  /// A card on screen.
  struct Shown: Equatable {
    let name: Name
    let card: Rules.NameCardShown
  }

  /// How long the pointer rests on a name first, so moving across the names doesn't flash cards.
  var pause: Duration = .milliseconds(400)
  /// What the card on a student's name says: the page rules' (model/nameCard.ts).
  var card: (Door.StudentId) async -> Rules.NameCardShown? = { _ in nil }
  /// A name's cell on screen, and the window it is in. Nil while the grid is in none.
  var place: (Int) -> (name: NSRect, window: NSWindow)? = { _ in nil }
  /// A key is moving through the grid: a name it lands on shows its card. A click that chooses a name shows none.
  var byKey = false
  private(set) var shown: Shown?
  private var resting: Int?
  private var waiting: Task<Void, Never>?
  private let panel = CardPanel()

  /// The pointer is on the name in a row, or on none.
  func rest(on name: Name?) {
    guard name?.row != resting else { return }
    put(nil)
    resting = name?.row
    guard let name else { return }
    waiting = Task { [weak self, pause] in
      try? await Task.sleep(for: pause)
      if !Task.isCancelled { await self?.open(name) }
    }
  }

  /// Another cell is chosen: the card goes. A name a key chose shows its own at once.
  func chose(_ name: Name?) {
    put(nil)
    guard byKey, let name else { return }
    waiting = Task { [weak self] in await self?.open(name) }
  }

  /// Puts it away. The pointer has to leave the name before it opens there again.
  func close() { put(nil) }

  /// The sheet changed under the card: it says what is true now, or goes if its student has left that row.
  func changed(_ at: (Int) -> Name?) {
    guard let shown else { return }
    guard let now = at(shown.name.row), now == shown.name else { return put(nil) }
    waiting?.cancel()
    waiting = Task { [weak self] in await self?.open(now) }
  }

  private func open(_ name: Name) async {
    guard let card = await card(name.id), !Task.isCancelled else { return }
    put(Shown(name: name, card: card))
  }

  private func put(_ card: Shown?) {
    if card == nil { waiting?.cancel() }
    shown = card
    if let card, let (name, window) = place(card.name.row) {
      let screen = window.screen?.visibleFrame ?? window.frame
      let view = NameCard(name: card.name.name, card: card.card)
      panel.show(view, within: NameCard.width, over: window) { CardPanel.origin($0, by: name, in: screen) }
    } else {
      panel.hide()
    }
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
