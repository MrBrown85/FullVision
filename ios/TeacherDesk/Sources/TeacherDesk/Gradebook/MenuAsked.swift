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

  /// Apple's symbol for each line, where the web has its own icon (web/CellMenu.tsx, web/TitleMenu.tsx,
  /// web/NameMenu.tsx).
  static let symbols = [
    "edit": "pencil", "clear": "xmark.circle", "missing": "exclamationmark.circle", "excused": "minus.circle",
    "late": "clock", "observe": "eye", "takeBack": "arrow.uturn.backward", "return": "paperplane",
    "grade": "checkmark.square", "results": "chart.bar", "undoBlanks": "arrow.uturn.backward",
    "page": "person.crop.square",
    "print": "printer", "delete": "trash",
    "only": "line.3.horizontal.decrease", "copy": "doc.on.doc", "excuse": "minus.circle",
    "undo": "arrow.uturn.backward",
  ]
}
