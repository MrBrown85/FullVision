#if os(macOS)
import AppKit
import TeacherKit

/// The grid's menus: what the page says is on each, and what a line chosen does. A menu acts on the score, the work or
/// the student it was opened on, wherever the rows and columns have gone by the time it closes.
@MainActor
struct GridMenus {
  private weak var grid: GridScroll?
  private let model: GradebookModel
  // A test puts its own in place of these: one of Apple's menus holds it up, and a page opens in a browser.
  var cell: (ScoreAt) async -> MenuAsked
  var title: (Rules.Work) async -> MenuAsked
  var name: (Door.StudentId) async -> MenuAsked
  /// Opens one of Apple's menus, and comes back once it has closed.
  var open: (NSMenu, NSPoint, NSView) -> Void = { $0.popUp(positioning: nil, at: $1, in: $2) }
  /// The title over a column, in Competencies: it opens the assessment.
  var page: (Int) -> Void

  init(_ grid: GridScroll) {
    let model = grid.model
    (self.grid, self.model) = (grid, model)
    cell = model.cellMenu
    title = model.titleMenu
    name = { student in
      guard let row = model.nameRow(student) else { return MenuAsked() }
      return await model.nameMenu(row)
    }
    page = { column in
      if let work = model.shown?.work(under: column) { NSWorkspace.shared.open(work.page) }
    }
  }

  func cellChose(_ action: Rules.CellAction, _ score: ScoreAt) {
    model.choose(action, at: score)
    // Edit Score opens the box: a key pressed before it has waits for it.
    grid?.isBusy = true
    grid?.answer()
  }

  func titleChose(_ action: Rules.TitleAction, _ work: Rules.Work) {
    Task {
      if let page = await model.choose(action, on: work) { NSWorkspace.shared.open(page) }
    }
  }

  /// The Return button under the title over a column.
  func returns(_ column: Int) {
    if let work = model.shown?.work(under: column) { model.askReturn(work) }
  }

  /// A line of a name's menu, or one of a list it opens.
  func nameChose(_ id: String, _ student: Door.StudentId) {
    if let row = model.nameRow(student) { model.choose(name: id, on: row) }
  }
}

/// A menu of the lines the page rules gave, as one of Apple's.
@MainActor
final class LineMenu: NSObject {
  private let chose: (String) -> Void

  init(chose: @escaping (String) -> Void) { self.chose = chose }

  /// A thin line parts the groups. A line that can't be chosen is grey, and says why when the pointer rests on it.
  func menu(_ asked: MenuAsked) -> NSMenu {
    let menu = list(asked.groups)
    if !asked.note.isEmpty { menu.insertItem(.sectionHeader(title: asked.note), at: 0) }
    return menu
  }

  private func list(_ groups: [[MenuAsked.Line]]) -> NSMenu {
    let menu = NSMenu()
    menu.autoenablesItems = false
    for (index, group) in groups.enumerated() {
      if index > 0 { menu.addItem(.separator()) }
      for line in group { menu.addItem(item(line)) }
    }
    return menu
  }

  /// A line with a list opens it beside itself, and a count sits at the line's end, as Apple's menus show one.
  private func item(_ line: MenuAsked.Line) -> NSMenuItem {
    let item = NSMenuItem(title: line.name, action: line.list.isEmpty ? #selector(pick(_:)) : nil, keyEquivalent: "")
    (item.target, item.representedObject) = (self, line.id)
    (item.isEnabled, item.toolTip) = (!line.isOff, line.off.isEmpty ? nil : line.off)
    item.image = MenuAsked.symbols[line.id].flatMap { NSImage(systemSymbolName: $0, accessibilityDescription: nil) }
    if let count = line.count, count > 0 { item.badge = NSMenuItemBadge(count: count) }
    if !line.hint.isEmpty { item.badge = NSMenuItemBadge(string: line.hint) }
    if !line.list.isEmpty { item.submenu = list(line.list) }
    return item
  }

  @objc func pick(_ item: NSMenuItem) {
    if let id = item.representedObject as? String { chose(id) }
  }
}
#endif
