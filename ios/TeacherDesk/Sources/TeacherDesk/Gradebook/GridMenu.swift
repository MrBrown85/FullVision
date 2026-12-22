import AppKit
import TeacherKit

/// The menus the grid asks the page for, and what it tells the page was chosen.
struct GridMenus {
  /// The menu on the score at a place.
  var cell: (Rules.Place) async -> MenuAsked = { _ in MenuAsked() }
  var cellChose: (Rules.CellAction, Rules.Place) -> Void = { _, _ in }
  /// The menu on the title over a column.
  var title: (Int) async -> MenuAsked = { _ in MenuAsked() }
  var titleChose: (Rules.TitleAction, Int) -> Void = { _, _ in }
  /// The Return button under the title over a column.
  var returns: (Int) -> Void = { _ in }
}

/// A menu of the lines the page rules gave, as one of Apple's.
@MainActor
final class LineMenu: NSObject {
  private let chose: (String) -> Void

  /// Apple's symbol for each line, where the web has its own icon (web/CellMenu.tsx, web/TitleMenu.tsx).
  private static let symbols = [
    "edit": "pencil", "clear": "xmark.circle", "missing": "exclamationmark.circle", "excused": "minus.circle",
    "late": "clock", "observe": "eye", "takeBack": "arrow.uturn.backward", "return": "paperplane",
    "results": "chart.bar", "undoBlanks": "arrow.uturn.backward",
  ]

  init(chose: @escaping (String) -> Void) { self.chose = chose }

  /// A thin line parts the groups. A line that can't be chosen is grey, and says why when the pointer rests on it.
  func menu(_ asked: MenuAsked) -> NSMenu {
    let menu = NSMenu()
    menu.autoenablesItems = false
    if !asked.note.isEmpty {
      menu.addItem(.sectionHeader(title: asked.note))
    }
    for (index, group) in asked.groups.enumerated() {
      if index > 0 { menu.addItem(.separator()) }
      for line in group {
        let item = NSMenuItem(title: line.name, action: #selector(pick(_:)), keyEquivalent: "")
        (item.target, item.representedObject) = (self, line.id)
        (item.isEnabled, item.toolTip) = (line.off.isEmpty, line.off.isEmpty ? nil : line.off)
        item.image = Self.symbols[line.id].flatMap { NSImage(systemSymbolName: $0, accessibilityDescription: nil) }
        menu.addItem(item)
      }
    }
    return menu
  }

  @objc func pick(_ item: NSMenuItem) {
    if let id = item.representedObject as? String { chose(id) }
  }
}
