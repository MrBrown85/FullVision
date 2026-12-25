import AppKit
import SwiftUI

/// Opens a menu under a name from the keyboard: SwiftUI's own opens only to the pointer.
@MainActor
final class MenuUnder {
  fileprivate var places: [String: NSHashTable<NSView>] = [:]

  func open(at name: String, _ lines: [(String, () -> Void)]) {
    guard let view = places[name]?.allObjects.first(where: { $0.window != nil }) else { return }
    let menu = NSMenu()
    for (words, act) in lines { menu.addItem(Line(words, act)) }
    // Its first line has the keyboard.
    menu.popUp(positioning: menu.items.first, at: NSPoint(x: 12, y: view.bounds.maxY + 4), in: view)
  }

  private final class Line: NSMenuItem {
    private let act: () -> Void

    init(_ words: String, _ act: @escaping () -> Void) {
      self.act = act
      super.init(title: words, action: #selector(press), keyEquivalent: "")
      target = self
    }

    @available(*, unavailable)
    required init(coder: NSCoder) { fatalError("Made in code") }

    @objc private func press() { act() }
  }
}

/// Lies behind a name, to say where its menu goes.
struct MenuPlace: NSViewRepresentable {
  let menu: MenuUnder
  let name: String

  func makeNSView(context: Context) -> NSView { Place() }

  func updateNSView(_ view: NSView, context: Context) {
    let here = menu.places[name] ?? .weakObjects()
    here.add(view)
    menu.places[name] = here
  }

  private final class Place: NSView {
    override var isFlipped: Bool { true }
    override func hitTest(_ point: NSPoint) -> NSView? { nil }
  }
}
