import AppKit
import TeacherKit

/// One thing in the grid a screen reader can land on. A grid we draw has nothing for VoiceOver to find, so each row
/// and cell is described by hand; where it is on screen is asked for when it is needed, since the sheet scrolls.
/// AppKit asks it on the main thread, as it asks every view.
final class GridElement: NSAccessibilityElement, @unchecked Sendable {
  nonisolated(unsafe) var frame: @MainActor () -> NSRect = { .zero }
  nonisolated(unsafe) var press: (@MainActor () -> Void)?
  /// Opens its menu, where it has one.
  nonisolated(unsafe) var menu: (@MainActor () -> Void)?
  nonisolated(unsafe) var index = 0
  nonisolated(unsafe) var rows = NSRange(location: 0, length: 1)
  nonisolated(unsafe) var columns = NSRange(location: 0, length: 1)

  override func accessibilityFrame() -> NSRect {
    let frame = frame
    return MainActor.assumeIsolated { frame() }
  }
  override func accessibilityIndex() -> Int { index }
  override func accessibilityRowIndexRange() -> NSRange { rows }
  override func accessibilityColumnIndexRange() -> NSRange { columns }
  override func accessibilityPerformPress() -> Bool {
    guard let press else { return false }
    MainActor.assumeIsolated { press() }
    return true
  }
  override func accessibilityPerformShowMenu() -> Bool {
    guard let menu else { return false }
    MainActor.assumeIsolated { menu() }
    return true
  }
}

/// The table a screen reader moves through: a row for each student, with their name and then each score, and the Class
/// Average under them. What each cell says is the page rules' (`spoken`), the same words the web page reads out.
@MainActor
final class GridAccess {
  let rows: [GridElement]
  let columns: [GridElement]
  /// Each row's cells: the name, then a score for every column.
  let cells: [[GridElement]]

  init(_ shown: GridShown, in table: CellsPart, names: NSView) {
    let heads = shown.sheet.pieces.flatMap { piece in
      piece.columns.map { column in
        [piece.assessment.title, column.row?.name ?? ""].filter { !$0.isEmpty }.joined(separator: ", ")
      }
    }
    var allRows: [GridElement] = []
    var allCells: [[GridElement]] = []
    for at in 0...shown.layout.rows {
      let row = Self.row(at, of: table)
      let name = Self.name(at, in: row, of: names, shown.layout)
      let scores =
        at < shown.layout.rows
        ? Self.student(shown.sheet.rows[at], at, name, in: row, of: table)
        : Self.averages(shown.sheet, heads, name, in: row, of: table)
      row.setAccessibilityChildren([name] + scores)
      allRows.append(row)
      allCells.append([name] + scores)
    }
    rows = allRows
    cells = allCells
    columns = ([""] + heads).enumerated().map { at, title in
      let column = GridElement()
      column.setAccessibilityRole(.column)
      column.setAccessibilityParent(table)
      column.setAccessibilityLabel(title)
      column.index = at
      return column
    }
  }

  /// A row, as wide as what shows of the sheet.
  private static func row(_ at: Int, of table: CellsPart) -> GridElement {
    let row = GridElement()
    row.setAccessibilityRole(.row)
    row.setAccessibilitySubrole(.tableRow)
    row.setAccessibilityParent(table)
    row.index = at
    row.frame = { [weak table] in
      guard let table else { return .zero }
      let (layout, seen) = (table.shown.layout, table.visibleRect)
      let top = at == layout.rows ? table.box(at, 0).minY : layout.head + CGFloat(at) * layout.row
      return table.onScreen(NSRect(x: seen.minX, y: top, width: seen.width, height: layout.row))
    }
    return row
  }

  /// A row's first cell, in the names that stay at the left.
  private static func name(_ at: Int, in row: GridElement, of names: NSView, _ layout: GridLayout) -> GridElement {
    let name = GridElement()
    name.setAccessibilityRole(.cell)
    name.setAccessibilityParent(row)
    (name.rows, name.columns) = (NSRange(location: at, length: 1), NSRange(location: 0, length: 1))
    name.frame = { [weak names] in
      guard let names else { return .zero }
      if at == layout.rows, let foot = (names as? NamesPart)?.grid?.footName { return foot.onScreen(foot.bounds) }
      return names.onScreen(NSRect(x: 0, y: CGFloat(at) * layout.row, width: layout.names, height: layout.row))
    }
    return name
  }

  /// Says a student's name, tags and grade on their name cell, and gives their scores.
  private static func student(
    _ student: Rules.SheetRow, _ at: Int, _ name: GridElement, in row: GridElement, of table: CellsPart
  ) -> [GridElement] {
    name.setAccessibilityLabel(student.student.name)
    let said = student.student.designations.map(\.words) + student.overall.grades.map(\.text) + [student.overall.word]
    name.setAccessibilityValue(said.filter { !$0.isEmpty }.joined(separator: ", "))
    let onName = Rules.Place(row: Double(at), column: Double(GridLayout.name))
    name.press = { [weak table] in table?.grid?.choose(onName) }
    name.menu = { [weak table] in table?.grid?.askMenu(on: onName) }
    return student.scores.enumerated().map { column, score in
      let cell = cell(at, column, in: row, of: table)
      let place = Rules.Place(row: Double(at), column: Double(column))
      cell.setAccessibilityLabel(score.spoken)
      cell.press = { [weak table] in table?.grid?.grade(place) }
      cell.menu = { [weak table] in table?.grid?.askMenu(on: place) }
      return cell
    }
  }

  /// The Class Average row: each cell says its column and the average under it.
  private static func averages(
    _ sheet: Rules.Sheet, _ heads: [String], _ name: GridElement, in row: GridElement, of table: CellsPart
  ) -> [GridElement] {
    name.setAccessibilityLabel(Rules.GradebookLabels.classAverage)
    name.setAccessibilityValue(sheet.classOverall.text)
    return sheet.pieces.flatMap(\.columns).enumerated().map { column, average in
      let cell = cell(sheet.rows.count, column, in: row, of: table)
      cell.setAccessibilityLabel(heads[column])
      cell.setAccessibilityValue(average.average.joined(separator: " "))
      cell.setAccessibilityHelp(Rules.GradebookLabels.viewResults)
      cell.press = { [weak table] in table?.grid?.pressAverage(column) }
      return cell
    }
  }

  private static func cell(_ row: Int, _ column: Int, in parent: GridElement, of table: CellsPart) -> GridElement {
    let cell = GridElement()
    cell.setAccessibilityRole(.cell)
    cell.setAccessibilityParent(parent)
    (cell.rows, cell.columns) = (NSRange(location: row, length: 1), NSRange(location: column + 1, length: 1))
    cell.frame = { [weak table] in
      guard let table else { return .zero }
      return table.onScreen(table.box(row, column))
    }
    return cell
  }
}

extension NSView {
  /// Where a part of it is on the screen.
  func onScreen(_ box: NSRect) -> NSRect { window?.convertToScreen(convert(box, to: nil)) ?? .zero }
}

extension CellsPart {
  /// Made when a screen reader first asks, and again for each new sheet.
  private var described: GridAccess {
    if let access { return access }
    let names = grid?.people ?? self
    let made = GridAccess(shown, in: self, names: names)
    access = made
    return made
  }

  override func isAccessibilityElement() -> Bool { true }
  override func accessibilityRole() -> NSAccessibility.Role? { .table }
  override func accessibilityLabel() -> String? { label }
  override func accessibilityChildren() -> [Any]? { described.rows }
  override func accessibilityRows() -> [Any]? { described.rows }
  override func accessibilityVisibleRows() -> [Any]? {
    let layout = shown.layout
    let foot = box(layout.rows, 0).minY - layout.head
    let seen = layout.rows(from: visibleRect.minY - layout.head, to: foot).filter { $0 < layout.rows }
    return (seen + [layout.rows]).map { described.rows[$0] }
  }
  override func accessibilityColumns() -> [Any]? { described.columns }
  override func accessibilityRowCount() -> Int { described.rows.count }
  override func accessibilityColumnCount() -> Int { described.columns.count }
  override func accessibilitySelectedCells() -> [Any]? { chosen.map { [$0] } ?? [] }

  override func accessibilityCell(forColumn column: Int, row: Int) -> Any? {
    guard described.cells.indices.contains(row), described.cells[row].indices.contains(column) else { return nil }
    return described.cells[row][column]
  }

  /// An average, or with the name's column what says Class Average.
  func spokenAverage(_ column: Int) -> GridElement? { described.cells[shown.layout.rows][column + 1] }

  /// The cell the keyboard is on.
  private var chosen: GridElement? {
    if let average = marks.average { return described.cells[shown.layout.rows][average + 1] }
    guard let place = marks.place, described.cells.indices.contains(Int(place.row)) else { return nil }
    let row = described.cells[Int(place.row)]
    return row.indices.contains(Int(place.column) + 1) ? row[Int(place.column) + 1] : nil
  }
}
