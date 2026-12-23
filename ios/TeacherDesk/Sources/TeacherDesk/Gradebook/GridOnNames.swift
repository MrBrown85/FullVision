import AppKit
import TeacherKit

/// A student's name in the grid: the menu a click, a right-click or Return opens on it, and the card on it.
extension GridScroll {
  /// Another cell is chosen, or none: the grid scrolls to it, a screen reader is told, and a name's card follows.
  func chose(_ place: Rules.Place?) {
    if let place { reveal(place) }
    NSAccessibility.post(element: cells, notification: .selectedCellsChanged)
    cards.chose(place.flatMap(name(at:)))
  }

  /// The name in a row, for its card.
  func name(in row: Int) -> NameCards.Name? {
    guard shown.sheet.rows.indices.contains(row) else { return nil }
    let student = shown.sheet.rows[row].student
    return NameCards.Name(row: row, id: student.id, name: student.name)
  }

  /// The name the keyboard is on, when it is on one.
  func name(at place: Rules.Place) -> NameCards.Name? {
    Int(place.column) == GridLayout.name ? name(in: Int(place.row)) : nil
  }

  /// A name's cell on screen, for the card to sit by.
  func nameOnScreen(_ row: Int) -> (name: NSRect, window: NSWindow)? {
    guard let window else { return nil }
    let (layout, seen) = (shown.layout, people.visibleRect)
    let cell = NSRect(x: 0, y: CGFloat(row) * layout.row, width: layout.names, height: layout.row)
    guard seen.intersects(cell) else { return nil }
    return (window.convertToScreen(people.convert(cell, to: nil)), window)
  }

  /// A click on a name opens its menu. With ⌘ or Shift held it opens the student's page, as the link does on the web.
  func pressName(_ row: Int, _ event: NSEvent) {
    if event.modifierFlags.isDisjoint(with: [.command, .shift]) {
      askNameMenu(row, at: event.locationInWindow)
    } else {
      model.desk.place = .student(shown.sheet.rows[row].student.id)
    }
  }

  /// Return or Space with a name chosen opens its menu under the name. False for any other key.
  func opensNameMenu(_ key: GridKey) -> Bool {
    guard key.name == "Enter" || key.name == " ", !key.shift, let place = marks.place,
      Int(place.column) == GridLayout.name
    else { return false }
    askNameMenu(Int(place.row), at: nil)
    return true
  }

  /// The menu on the name in a row: at the pointer, or under the name when a key or a screen reader asked.
  func askNameMenu(_ row: Int, at inWindow: NSPoint?) {
    guard shown.sheet.rows.indices.contains(row) else { return }
    let student = shown.sheet.rows[row].student.id
    let under = people.convert(GridNames.under(row, shown.layout), to: nil)
    window?.makeFirstResponder(self)
    choose(Rules.Place(row: Double(row), column: Double(GridLayout.name)))
    Task { [weak self] in
      guard let self else { return }
      await hold(row: row, onName: .menu) {
        let asked = await menus.name(student)
        // A menu puts the card away.
        cards.close()
        popUp(asked, at: inWindow ?? under) { [weak self] id in self?.menus.nameChose(id, student) }
      }
    }
  }
}
