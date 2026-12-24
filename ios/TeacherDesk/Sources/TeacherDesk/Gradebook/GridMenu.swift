import AppKit
import TeacherKit

/// A menu's lines, in the groups a thin line parts, and a note over them.
struct MenuAsked: Equatable {
  /// A line of a menu, or of the list a line opens.
  struct Line: Equatable, Identifiable {
    let id: String
    let name: String
    /// Why it can't be chosen. Empty when it can.
    var off = ""
    /// Said at its end: the class's average, by View Class Results.
    var hint = ""
    /// How many it acts on, at its end. With none, it is grey (ui/PointMenu.tsx).
    var count: Int?
    /// The list it opens beside it, in groups.
    var list: [[Line]] = []

    var isOff: Bool { !off.isEmpty || count == 0 }
  }

  var groups: [[Line]] = []
  var note = ""

  init(groups: [[Line]] = [], note: String = "") {
    (self.groups, self.note) = (groups, note)
  }

  init(_ groups: [[Rules.CellMenuLine]]) {
    self.init(groups: groups.map { $0.map { Line(id: $0.id.rawValue, name: $0.name, off: $0.off) } })
  }

  init(_ menu: Rules.TitleMenu) {
    self.init(groups: menu.groups.map { $0.map { Line(id: $0.id.rawValue, name: $0.name) } }, note: menu.note)
  }

  /// The menu on a name, whose lines count what they act on and open lists.
  init(_ groups: [[Rules.NameMenuLine]]) {
    self.init(
      groups: groups.map { group in
        group.map { line in
          let list = line.list.map { $0.map { Line(id: $0.id, name: $0.name, count: Int($0.count)) } }
          return Line(
            id: line.id.rawValue, name: line.name, off: line.off, count: line.count.map { Int($0) }, list: list)
        }
      })
  }

  /// With a few words at the end of one line.
  func with(_ hint: String, beside id: String) -> MenuAsked {
    var asked = self
    for group in groups.indices {
      for line in groups[group].indices where groups[group][line].id == id { asked.groups[group][line].hint = hint }
    }
    return asked
  }
}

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

  /// Apple's symbol for each line, where the web has its own icon (web/CellMenu.tsx, web/TitleMenu.tsx,
  /// web/NameMenu.tsx).
  private static let symbols = [
    "edit": "pencil", "clear": "xmark.circle", "missing": "exclamationmark.circle", "excused": "minus.circle",
    "late": "clock", "observe": "eye", "takeBack": "arrow.uturn.backward", "return": "paperplane",
    "grade": "checkmark.square", "results": "chart.bar", "undoBlanks": "arrow.uturn.backward",
    "page": "person.crop.square",
    "print": "printer", "delete": "trash",
    "only": "line.3.horizontal.decrease", "copy": "doc.on.doc", "excuse": "minus.circle",
    "undo": "arrow.uturn.backward",
  ]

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
    item.image = Self.symbols[line.id].flatMap { NSImage(systemSymbolName: $0, accessibilityDescription: nil) }
    if let count = line.count, count > 0 { item.badge = NSMenuItemBadge(count: count) }
    if !line.hint.isEmpty { item.badge = NSMenuItemBadge(string: line.hint) }
    if !line.list.isEmpty { item.submenu = list(line.list) }
    return item
  }

  @objc func pick(_ item: NSMenuItem) {
    if let id = item.representedObject as? String { chose(id) }
  }
}
