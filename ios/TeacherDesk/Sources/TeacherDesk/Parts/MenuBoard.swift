import AppKit
import SwiftUI

/// One line of an open menu, as the system's menu has it.
struct MenuLine: Identifiable {
  enum Kind { case line, heading, parting }

  let id: Int
  let item: NSMenuItem
  let kind: Kind
  let isRed: Bool
  /// As it was drawn. The system's own may be written again while the menu is open.
  let title: String
  let isOn: Bool
  let canPress: Bool

  @MainActor init(_ item: NSMenuItem, at: Int, red: Set<String>) {
    (id, self.item, title, isOn) = (at, item, item.title, item.state == .on)
    kind = item.isSeparatorItem ? .parting : item.isSectionHeader ? .heading : .line
    isRed = red.contains(item.title)
    canPress = kind == .line && item.isEnabled
  }

  /// Whether the system's menu still has the line that is drawn, in the same place. If not, a press does nothing: it
  /// could be another student's, or another status.
  @MainActor var isStill: Bool {
    item.menu?.index(of: item) == id && item.title == title && (item.state == .on) == isOn && !item.isHidden
      && (kind != .line || item.isEnabled == canPress)
  }

  /// What shows of a menu: no line twice over between groups, and none at an end.
  @MainActor static func all(of menu: NSMenu, red: Set<String>) -> [MenuLine] {
    var lines: [MenuLine] = []
    for (at, item) in menu.items.enumerated() where !item.isHidden {
      let line = MenuLine(item, at: at, red: red)
      if line.kind == .parting, lines.last.map({ $0.kind == .parting }) ?? true { continue }
      if line.kind != .parting, item.title.isEmpty, item.image == nil { continue }
      lines.append(line)
    }
    while lines.last.map({ $0.kind != .line }) == true { lines.removeLast() }
    return lines
  }
}

/// An open menu: the window it is in, what is lit, and the keys and presses it takes while it is open.
@MainActor @Observable
final class MenuBoard {
  let lines: [MenuLine]
  var lit: Int?
  /// Where each line is, in the menu's own view.
  @ObservationIgnored var places: [Int: CGRect] = [:]
  /// Moved to by the keyboard, so it is brought into view.
  private(set) var reached: Int?
  @ObservationIgnored var whenShut: (() -> Void)?

  @ObservationIgnored private let under: NSRect
  @ObservationIgnored private weak var parent: NSWindow?
  @ObservationIgnored private var panel: MenuPanel?
  @ObservationIgnored private var watch: Any?
  @ObservationIgnored private var leaves: [any NSObjectProtocol] = []
  @ObservationIgnored private var child: MenuBoard?
  @ObservationIgnored private weak var from: MenuBoard?
  @ObservationIgnored private var typed = (words: "", at: 0.0)
  @ObservationIgnored private var red: Set<String>

  init(_ lines: [MenuLine], under: NSRect, of parent: NSWindow, from: MenuBoard? = nil) {
    (self.lines, self.under, self.parent, self.from) = (lines, under, parent, from)
    red = Set(lines.filter(\.isRed).map(\.title))
  }

  var isChoice: Bool { lines.contains(where: \.isOn) }

  func show(litFirst: Bool) {
    guard let parent else { return }
    if litFirst { lit = (lines.first { $0.isOn && $0.canPress } ?? lines.first(where: \.canPress))?.id }
    let panel = MenuPanel(self, look: parent.effectiveAppearance)
    self.panel = panel
    let page = from == nil ? parent.frame : parent.parent?.frame ?? parent.frame
    panel.place(at: under, beside: from != nil, on: parent.screen ?? .main, over: page)
    parent.addChildWindow(panel, ordered: .above)
    if from == nil { listen(parent) }
  }

  func shut() {
    guard let panel else { return }
    child?.shut()
    if let watch { NSEvent.removeMonitor(watch) }
    leaves.forEach(NotificationCenter.default.removeObserver)
    (watch, leaves, self.panel) = (nil, [], nil)
    panel.parent?.removeChildWindow(panel)
    panel.orderOut(nil)
    whenShut?()
  }

  private var isStill: Bool { lines.allSatisfy(\.isStill) && child?.isStill ?? true }
  private var top: MenuBoard { from?.top ?? self }
  private var front: MenuBoard { child?.front ?? self }

  /// Does what the line does, once every menu is shut.
  func press(_ id: Int?) {
    guard let line = lines.first(where: { $0.id == id }), line.canPress else { return }
    guard line.isStill else { return top.shut() }
    if line.item.submenu != nil { return open(line, litFirst: false) }
    top.shut()
    line.item.menu?.performActionForItem(at: line.id)
  }

  /// The pointer is over a line, or over none.
  func point(at place: CGPoint?) {
    let seen = panel?.contentView?.bounds.insetBy(dx: MenuPanel.edge, dy: MenuPanel.edge) ?? .zero
    let line = place.flatMap { place in
      seen.contains(place) ? lines.first { $0.canPress && places[$0.id]?.contains(place) == true } : nil
    }
    if line == nil, child != nil { return }
    if lit != line?.id { lit = line?.id }
    panel?.contentView?.toolTip = line?.item.toolTip
    guard let line else { return }
    if line.item.submenu != nil { open(line, litFirst: false) } else { child?.shut() }
  }

  private func open(_ line: MenuLine, litFirst: Bool) {
    if child?.lines.first?.item.menu === line.item.submenu, child != nil { return }
    child?.shut()
    guard line.isStill, let menu = line.item.submenu, let panel, let view = panel.contentView else { return }
    let inside = MenuLine.all(of: menu, red: red)
    guard !inside.isEmpty, let box = places[line.id] else { return }
    let place = panel.convertToScreen(view.convert(view.isFlipped ? box : view.bounds, to: nil))
    let child = MenuBoard(inside, under: place, of: panel, from: self)
    child.whenShut = { [weak self] in self?.child = nil }
    self.child = child
    child.show(litFirst: litFirst)
  }

  /// The press that opened it, still held: it may go down to a line and choose it by letting go.
  func drag(to place: NSPoint, isOver: Bool) {
    guard let panel, let view = panel.contentView, panel.frame.contains(place) else { return }
    let at = view.convert(panel.convertPoint(fromScreen: place), from: nil)
    point(at: at)
    if isOver { press(lit) }
  }
}

// MARK: - What it hears while it is open

extension MenuBoard {
  private func listen(_ parent: NSWindow) {
    watch = NSEvent.addLocalMonitorForEvents(
      matching: [.keyDown, .leftMouseDown, .rightMouseDown, .otherMouseDown, .scrollWheel]
    ) { [weak self] event in MainActor.assumeIsolated { self?.hear(event) == true } ? nil : event }
    let centre = NotificationCenter.default
    // Its own lines have changed: what is drawn is no longer what a press would do.
    let changes = [NSMenu.didChangeItemNotification, NSMenu.didAddItemNotification, NSMenu.didRemoveItemNotification]
    let ends: [(NSNotification.Name, NSWindow?)] = [
      (NSWindow.didResignKeyNotification, parent), (NSWindow.willCloseNotification, parent),
      (NSWindow.didResizeNotification, parent), (NSApplication.didResignActiveNotification, nil),
    ]
    leaves = ends.map { name, window in
      centre.addObserver(forName: name, object: window, queue: .main) { [weak self] _ in
        MainActor.assumeIsolated { self?.shut() }
      }
    }
    leaves += changes.map { name in
      centre.addObserver(forName: name, object: nil, queue: .main) { [weak self] _ in
        MainActor.assumeIsolated { if self?.isStill == false { self?.shut() } }
      }
    }
  }

  /// Whether the menu took it. A press outside shuts the menu and does no more, as on the web.
  private func hear(_ event: NSEvent) -> Bool {
    if event.window is MenuPanel { return false }
    let isHere = event.window === parent
    if event.type == .keyDown { return isHere && front.key(event) }
    if event.type != .scrollWheel { shut() }
    return isHere
  }

  private func key(_ event: NSEvent) -> Bool {
    if event.modifierFlags.contains(.command) {
      top.shut()
      return false
    }
    switch event.specialKey {
    case .downArrow: step(1)
    case .upArrow: step(-1)
    case .home, .pageUp: reach(lines.first(where: \.canPress))
    case .end, .pageDown: reach(lines.last(where: \.canPress))
    case .rightArrow: if let line = lines.first(where: { $0.id == lit }) { open(line, litFirst: true) }
    case .leftArrow: if from != nil { shut() }
    case .carriageReturn, .enter: pressLit()
    case .tab, .backTab: top.shut()
    default:
      if event.keyCode == 53 { shut() } else { find(event) }
    }
    return true
  }

  private func pressLit() {
    guard let line = lines.first(where: { $0.id == lit }) else { return }
    if line.item.submenu == nil { press(lit) } else { open(line, litFirst: true) }
  }

  private func step(_ by: Int) {
    let all = lines.filter(\.canPress)
    guard !all.isEmpty else { return }
    let at = all.firstIndex { $0.id == lit }.map { $0 + by } ?? (by > 0 ? 0 : all.count - 1)
    reach(all[(at + all.count) % all.count])
  }

  private func reach(_ line: MenuLine?) { (lit, reached) = (line?.id, line?.id) }

  /// Typing goes to the line that starts with it. Space chooses, unless it is part of a name being typed.
  private func find(_ event: NSEvent) {
    guard let more = event.charactersIgnoringModifiers?.lowercased(), !more.isEmpty else { return }
    let isNew = event.timestamp - typed.at > 1
    if more == " ", isNew || typed.words.isEmpty { return pressLit() }
    typed = ((isNew ? "" : typed.words) + more, event.timestamp)
    if let line = lines.first(where: { $0.canPress && $0.title.lowercased().hasPrefix(typed.words) }) {
      reach(line)
    }
  }
}
