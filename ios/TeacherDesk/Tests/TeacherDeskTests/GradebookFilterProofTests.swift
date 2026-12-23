import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The Filter panel and Show on the Mac: lines A5, A9, B6 to B10, B13 and B15 of docs/plans/gradebook-parity.md.
@MainActor
struct GradebookFilterProofTests {
  let mac: OneMac

  init() throws { mac = try OneMac() }

  private func demo(width: CGFloat = 1440, height: CGFloat = 800) async throws -> GradebookWindow {
    let desk = try mac.desk()
    await desk.open()
    await desk.startDemo()
    let page = try await GradebookWindow(desk, width: width, height: height)
    try await until { page.sheet?.shows.count == 4 }
    return page
  }

  private func lists(_ page: GradebookWindow) async throws -> Rules.FilterLists {
    try #require(await GradebookModel(page.desk).filterLists())
  }

  // B6: Filter opens over the grid, with a list for each thing the class has, and each narrows the columns.
  @Test func filterOpensAListForEachThingTheClassHas() async throws {
    let page = try await demo()
    defer { page.close() }
    let (has, grid) = (try await lists(page), try #require(page.grid?.frame))
    let panel = try await page.openFilter()
    let counts = [
      has.categories.count, has.competencies.folders.count + has.competencies.loose.count, has.modules.count,
    ]
    #expect(panel.lists == counts && !counts.contains(0) && page.grid?.frame == grid)
    let all = try #require(page.sheet?.pieces.map(\.assessment.id))
    let shown = { page.sheet?.pieces.map(\.assessment) ?? [] }
    for (at, line) in [1, counts[0] + 2, counts[0] + counts[1] + 3].enumerated() {
      try await panel.press(line)
      try await until { shown().count < all.count }
      let inside = Set(has.competencies.folders[0].competencies.map(\.id))
      #expect(
        shown().allSatisfy { work in
          switch at {
          case 0: work.categoryId == has.categories[0].id
          case 1: !inside.isDisjoint(with: work.competencyIds)
          default: work.moduleId == has.modules[0].id
          }
        })
      try panel.pressClear()
      try await until { shown().map(\.id) == all && panel.tick(line) == Optional(.none) }
    }
  }

  // B6: a list with nothing in it for this class is left out.
  @Test(arguments: [(true, true, [1, 4]), (false, true, [4]), (true, false, [1]), (false, false, [])])
  func leavesOutAListTheClassHasNothingFor(_ hasCategory: Bool, _ hasMap: Bool, _ lists: [Int]) async throws {
    var one = try OneClassChanged()
    if !hasCategory { one.book["categories"] = [Any]() }
    if !hasMap { one.map["subjects"] = [Any]() }
    one.serve(mac)
    let page = try await GradebookWindow(try await mac.signedIn())
    defer { page.close() }
    try await until { page.sheet?.rows.count == 5 }
    let panel = try await page.openFilter()
    #expect(panel.lists == lists)
  }

  // B7: a folder's box ticks everything in it and shows a dash for some, and its chevron opens it.
  @Test func aFolderTicksAllItsCompetencies() async throws {
    let page = try await demo()
    defer { page.close() }
    let has = try await lists(page)
    let (folder, panel) = (has.competencies.folders[0], try await page.openFilter())
    let (line, count) = (has.categories.count + 2, folder.competencies.count)
    let inside = line + 1...line + count
    let closed = try #require(panel.list?.numberOfRows)
    try await panel.press(line)
    try await until { panel.tick(line) == .all }
    try panel.pressChevron(line)
    try await until { panel.list?.numberOfRows == closed + count }
    #expect(count > 1 && inside.allSatisfy { panel.tick($0) == .all })
    try await panel.press(line + 1)
    try await until { panel.tick(line) == .some }
    #expect(panel.tick(line + 1) == Optional(.none) && panel.tick(line + 2) == .all)
    try await panel.press(line)
    try await until { panel.tick(line) == .all && inside.allSatisfy { panel.tick($0) == .all } }
    try await panel.press(line)
    try await until { panel.tick(line) == Optional(.none) && inside.allSatisfy { panel.tick($0) == Optional(.none) } }
    try panel.pressChevron(line)
    try await until { panel.list?.numberOfRows == closed }
  }

  // B8: ticking keeps the panel open, on the same line and as far down.
  @Test func tickingKeepsThePanelOpenWhereItWas() async throws {
    let page = try await demo()
    defer { page.close() }
    let panel = try await page.openFilter()
    try await panel.openEveryFolder()
    let list = try #require(panel.list)
    let last = list.numberOfRows - 1
    list.selectRowIndexes([last], byExtendingSelection: false)
    list.scrollRowToVisible(last)
    let seen = list.visibleRect
    #expect(seen.minY > 0)
    let all = try #require(page.sheet?.pieces.count)
    for tick in [FilterPanelOpen.Tick.all, .none] {
      try panel.key("Space")
      try await until { panel.tick(last) == tick && (page.sheet?.pieces.count == all) == (tick == .none) }
      #expect(page.panel != nil && list.selectedRow == last && list.visibleRect == seen)
    }
  }

  // B9: ↑ and ↓ move, → opens a folder and ← closes it, and Escape closes the panel. The keyboard goes back where it was.
  @Test func thePanelsKeysMoveAndOpenAndClose() async throws {
    let page = try await demo()
    defer { page.close() }
    let (has, grid) = (try await lists(page), try #require(page.grid))
    grid.window?.makeFirstResponder(grid)
    let panel = try await page.openFilter()
    let list = try #require(panel.list)
    try await until { panel.window.firstResponder === list }
    let (closed, folder) = (list.numberOfRows, has.categories.count + 2)
    try panel.key("Down")
    try await until { list.selectedRow == 1 }
    try panel.key("Down")
    try await until { list.selectedRow == 2 }
    try panel.key("Up")
    try await until { list.selectedRow == 1 }
    while list.selectedRow < folder { try panel.key("Down") }
    #expect(list.selectedRow == folder)
    try panel.key("Right")
    try await until { list.numberOfRows == closed + has.competencies.folders[0].competencies.count }
    #expect(list.selectedRow == folder)
    try panel.key("Left")
    try await until { list.numberOfRows == closed }
    #expect(list.selectedRow == folder && page.panel != nil)
    try panel.key("Escape")
    try await until { page.panel == nil }
    #expect(grid.window?.firstResponder === grid)
  }

  // B10: with every folder open, the panel under its button is inside the narrowest and shortest window there is.
  @Test func thePanelFitsTheSmallestWindow() async throws {
    let page = try await demo(width: DeskWindow.narrowest, height: 600)
    defer { page.close() }
    let whole = page.onScreen()
    let panel = try await page.openFilter()
    try await panel.openEveryFolder()
    #expect(whole.contains(panel.window.frame))
    let inside = NSRect(origin: .zero, size: panel.window.frame.size)
    #expect(panel.clear.map(inside.contains) == true)
  }

  // B13: Show has a choice for each kind of work waiting, one at a time, and leaves the rows and columns with some.
  @Test func showHasAChoiceForEachKindOfWorkWaiting() async throws {
    let page = try await demo()
    defer { page.close() }
    let whole = try #require(page.sheet)
    #expect(whole.shows.map(\.name) == ["All", "To Grade", "To Return", "Questions"])
    #expect(whole.shows.dropFirst().allSatisfy { ($0.count ?? 0) > 0 })
    for (at, show) in [Rules.Show.toGrade, .toReturn, .questions].enumerated() {
      try page.pressInBar(at + 1)
      try await until { page.sheet?.show == show }
      let sheet = try #require(page.sheet)
      #expect(sheet.rows.map(\.student.id) == whole.rows.filter { $0.waits.contains(show) }.map(\.student.id))
    }
    // A second press goes back to All.
    try page.pressInBar(3)
    try await until { page.sheet?.show == .all }
    // Someone with nothing to ask: no Questions. With nothing waiting at all: no Show.
    let quiet = try #require(whole.rows.first { !$0.waits.contains(.questions) && !$0.waits.isEmpty }).student
    page.grid?.menus.nameChose("only", quiet.id)
    try await until { page.sheet?.rows.count == 1 }
    #expect(page.sheet?.shows.map(\.id).contains(.questions) == false && page.sheet?.shows.first?.id == .all)
    let done = try #require(whole.rows.first { $0.waits.isEmpty }).student
    page.grid?.menus.nameChose("only", quiet.id)
    try await until { page.sheet?.rows.count == 27 }
    page.grid?.menus.nameChose("only", done.id)
    try await until { page.sheet?.rows.map(\.student.id) == [done.id] }
    #expect(page.sheet?.shows.isEmpty == true)
  }

  // B15: resting on one of Show's choices dims the scores and names it would hide, in Scores alone.
  @Test func restingOnAChoiceDimsWhatItWouldHide() async throws {
    let page = try await demo()
    defer { page.close() }
    let (grid, sheet) = (try #require(page.grid), try #require(page.sheet))
    func score(where isSo: @escaping (Rules.SheetMark) -> Bool) throws -> NSRect {
      let row = try #require(sheet.rows.indices.first { sheet.rows[$0].marks.contains(where: isSo) })
      return grid.cells.box(row, try #require(sheet.rows[row].marks.firstIndex(where: isSo)))
    }
    func name(waits: Bool) throws -> NSRect {
      let row = try #require(sheet.rows.firstIndex { $0.waits.contains(.toGrade) == waits })
      return NSRect(x: 0, y: CGFloat(row) * 40, width: grid.people.bounds.width - 2, height: 40)
    }
    let (kept, hidden) = (try score { $0.waiting.toGrade }, try score { !$0.waiting.toGrade && $0.shown.level > 0 })
    func drawn() throws -> [Drawn] {
      [
        try Drawn(grid.cells, kept), try Drawn(grid.people, name(waits: true)),
        try Drawn(grid.cells, hidden), try Drawn(grid.people, name(waits: false)),
      ]
    }
    let before = try drawn()
    try page.rest(on: 1)
    try await until { grid.marks.preview == .toGrade }
    let during = try drawn()
    #expect(during[0] == before[0] && during[1] == before[1])
    #expect(during[2] != before[2] && during[3] != before[3])
    // It only shows: nobody has gone.
    #expect(page.sheet?.rows.count == sheet.rows.count && page.sheet?.show == .all)
    try page.rest(on: nil)
    try await until { grid.marks.preview == .all }
    #expect(try drawn() == before)
    // Pressed, it is the list itself, and nothing in it dims.
    try page.rest(on: 2)
    try await until { grid.marks.preview == .toReturn }
    try page.pressInBar(2)
    try await until { page.sheet?.show == .toReturn }
    #expect(grid.marks.preview == .all)
    try page.rest(on: nil)
    page.show(.competencies)
    try await until { page.grid?.shown.layout.isScores == false }
    try page.rest(on: 1)
    try await Task.sleep(for: .milliseconds(400))
    #expect(page.grid?.marks.preview == .all)
  }

  // A5: another class starts with no filters and Show on All, and so does this one when it is opened again.
  @Test func anotherClassStartsWithNoFiltersAndShowOnAll() async throws {
    let page = try await demo()
    defer { page.close() }
    let first = try #require(page.desk.classId)
    let all = try #require(page.sheet?.pieces.count)
    let made = try await page.desk.door.engine.value(String.self, "createCourse({ name: 'Other' }).id")
    let second = Door.ClassId(rawValue: try #require(made))
    let panel = try await page.openFilter()
    try await panel.press(1)
    try await until { (page.sheet?.pieces.count ?? all) < all }
    try panel.key("Escape")
    try page.pressInBar(1)
    try await until { page.sheet?.show == .toGrade }
    await page.desk.openClass(second)
    try await until { page.desk.classId == second && page.sheet == nil }
    await page.desk.openClass(first)
    try await until { page.sheet?.pieces.count == all }
    #expect(page.sheet?.show == .all && page.sheet?.rows.count == 27)
    let again = try await page.openFilter()
    #expect(again.tick(1) == Optional(.none))
  }

  // A9: filters that match nothing offer Clear Filters, and a search that finds no one offers Clear Search.
  @Test func whatFindsNothingOffersTheWayBack() async throws {
    let page = try await demo()
    defer { page.close() }
    let (has, sheet) = (try await lists(page), try #require(page.sheet))
    let apart = has.categories.indices.flatMap { at in has.modules.indices.map { (at, $0) } }.first {
      category, module in
      !sheet.pieces.contains {
        $0.assessment.categoryId == has.categories[category].id && $0.assessment.moduleId == has.modules[module].id
      }
    }
    let (category, module) = try #require(apart)
    let panel = try await page.openFilter()
    let list = try #require(panel.list)
    try await panel.press(category + 1)
    try await panel.press(list.numberOfRows - has.modules.count + module)
    try await until { page.grid == nil }
    try panel.key("Escape")
    try await until { page.panel == nil && page.buttonsInPage.count == 1 }
    try page.click(page.buttonsInPage[0])
    try await until { page.sheet?.pieces.count == sheet.pieces.count }
    try await page.write("nobody at all")
    try await until { page.grid == nil && page.buttonsInPage.count == 1 }
    try page.click(page.buttonsInPage[0])
    try await until { page.sheet?.rows.count == 27 }
    #expect(page.search?.stringValue.isEmpty == true)
  }
}
