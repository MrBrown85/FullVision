import AppKit
import Foundation
import SwiftUI
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// A student's name in the Mac's Gradebook: the menu on it and the card on it. The menu's lines and what a line does,
/// and what the card says, are the page rules' (model/nameActs.ts, model/nameCard.ts).
@MainActor
struct GradebookNameTests {
  let mac: OneMac

  init() throws { mac = try OneMac() }

  /// A line of a list a name's line opens.
  private func line(_ menu: MenuAsked, _ id: String, _ name: String) throws -> MenuAsked.Line {
    let opens = try #require(menu.groups.joined().first { $0.id == id })
    return try #require(opens.list.joined().first { $0.name == name })
  }

  /// A student's row, the menu on their name, and the name.
  private struct Asked {
    let row: Rules.NameRow
    let menu: MenuAsked
    let name: String
  }

  /// The first student with a blank cell on screen.
  private func withBlanks(_ page: GradebookOpened) async throws -> Asked {
    for row in page.shown.sheet.rows {
      let asked = try #require(page.model.nameRow(row.student.id, page.desk))
      let menu = await page.model.nameMenu(asked, page.desk)
      if try line(menu, "missing", "All Blank Cells").count ?? 0 > 0 {
        return Asked(row: asked, menu: menu, name: row.student.name)
      }
    }
    throw CancellationError()
  }

  @Test func theMenuOnANameCountsAndMarksTheWorkOnScreen() async throws {
    let page = try await GradebookOpened.open(mac)
    let (desk, model) = (page.desk, page.model)
    var copied: [String] = []
    model.copy = { text in
      copied.append(text)
      return true
    }
    let found = try await withBlanks(page)
    let (row, menu, name) = (found.row, found.menu, found.name)
    #expect(row.shown.count == page.shown.sheet.pieces.count && row.only.isEmpty)
    // D7 D8: the lines, less Add Observation, which the Mac does not have yet.
    #expect(
      menu.groups.first?.map(\.name) == ["Open Student Page", "Show Only This Student", "Copy Missing Work List"])
    #expect(menu.groups.last?.map(\.name) == ["Mark Missing", "Excuse", "Clear"])
    // D9: every blank cell on screen is marked Missing, and the message offers them back.
    let all = try line(menu, "missing", "All Blank Cells")
    let blanks = try #require(all.count)
    model.choose(name: all.id, on: row, desk)
    try await until { model.told != nil }
    #expect(model.told?.words == "\(blanks) blank \(blanks == 1 ? "cell" : "cells") marked Missing for \(name)")
    #expect(model.told?.hasUndo == true)
    var after = await model.nameMenu(row, desk)
    #expect(try line(after, "missing", "All Blank Cells").isOff)
    let missing = try #require(after.groups.joined().first { $0.id == "copy" }?.count)
    #expect(missing >= blanks)
    // D8: the missing work goes on the clipboard, under who and which class, and the message has no Undo.
    model.choose(name: "copy", on: row, desk)
    try await until { model.told?.words == "Missing work list copied" }
    #expect(model.told?.hasUndo == false)
    let lines = try #require(copied.first).split(separator: "\n")
    #expect(lines.count == missing + 1 && lines[0].hasPrefix("\(name): missing work in "))
    // D14: Undo Last Marking is there after a marking, and puts the blanks back.
    #expect(after.groups.last?.last?.name == "Undo Last Marking")
    model.choose(name: "undo", on: row, desk)
    try await until {
      after = await model.nameMenu(row, desk)
      return try line(after, "missing", "All Blank Cells").count == blanks
    }
    #expect(after.groups.last?.last?.name == "Clear")
    // D10 D11: Excuse takes the blank and the Missing cells, and Clear takes every Excused off the row again.
    let both = try line(after, "excuse", "Blank and Missing Cells")
    let cells = try #require(both.count)
    model.choose(name: both.id, on: row, desk)
    try await until { model.told?.words == "\(cells) cells marked Excused for \(name)" }
    after = await model.nameMenu(row, desk)
    let excused = try line(after, "clear", "All Excused")
    #expect(try #require(excused.count) >= cells)
    model.choose(name: excused.id, on: row, desk)
    try await until { model.told?.words.hasPrefix("Excused cleared from ") == true }
    after = await model.nameMenu(row, desk)
    #expect(try line(after, "clear", "All Excused").isOff)
  }

  @Test func showOnlyThisStudentNarrowsThePageAndOpenStudentPageLeavesIt() async throws {
    let page = try await GradebookOpened.open(mac)
    let (desk, model) = (page.desk, page.model)
    let student = page.shown.sheet.rows[4].student
    let row = try #require(model.nameRow(student.id, desk))
    // D7: theirs is the only row, and the line turns to showing everyone again.
    model.choose(name: "only", on: row, desk)
    try await until { model.choices?.filters.students == [student.id] }
    await model.read(desk)
    #expect(page.shown.sheet.rows.map(\.student.id) == [student.id])
    let alone = try #require(model.nameRow(student.id, desk))
    let menu = await model.nameMenu(alone, desk)
    #expect(menu.groups.first?.map(\.name).contains("Show All Students") == true)
    model.choose(name: "only", on: alone, desk)
    try await until { model.choices?.filters.students == [] }
    await model.read(desk)
    #expect(page.shown.sheet.rows.count == 27)
    model.choose(name: "page", on: row, desk)
    try await until { desk.place == .student(student.id) }
  }

  @Test func aNameOpensItsMenuByClickRightClickReturnAndVoiceOver() async throws {
    let page = try await GradebookOpened.open(mac)
    let grid = GridScroll(page.shown, corner: NSView())
    grid.frame = NSRect(x: 0, y: 0, width: 1200, height: 700)
    var asked: [Door.StudentId] = []
    var chosen: [Rules.Place] = []
    var held: GridMarks?
    // No lines, so nothing pops up to wait on.
    grid.menus.name = { student in
      asked.append(student)
      held = grid.marks
      return MenuAsked()
    }
    grid.onChoose = { chosen.append($0) }
    let students = page.shown.sheet.rows.map(\.student.id)
    func onName(_ row: Int) -> NSPoint {
      grid.people.convert(NSPoint(x: 20, y: (CGFloat(row) + 0.5) * page.shown.layout.row), to: nil)
    }
    // D6: a right-click on a name asks for its menu and chooses the name.
    #expect(grid.hit(onName(1)) == .name(row: 1, isOnName: true))
    #expect(grid.askMenu(at: onName(1)))
    try await until { asked == [students[1]] }
    #expect(held?.hoverRow == 1 && held?.onName == .menu)
    #expect(chosen == [Rules.Place(row: 1, column: Double(GridLayout.name))])
    // A click on the name itself opens the menu; with ⌘ held it opens the student's page.
    var opened: [Door.StudentId] = []
    grid.onOpen = { opened.append($0) }
    func click(_ row: Int, _ flags: NSEvent.ModifierFlags) throws -> NSEvent {
      try #require(
        NSEvent.mouseEvent(
          with: .leftMouseDown, location: onName(row), modifierFlags: flags, timestamp: 0, windowNumber: 0,
          context: nil, eventNumber: 0, clickCount: 1, pressure: 1))
    }
    grid.mouseDown(with: try click(5, []))
    try await until { asked.last == students[5] }
    grid.mouseDown(with: try click(6, .command))
    #expect(opened == [students[6]] && asked.last == students[5])
    // K2: Return with a name chosen opens it too, and takes no turn from the keys after it.
    grid.show(page.shown, over: GridOver(place: Rules.Place(row: 2, column: Double(GridLayout.name))))
    grid.send(GridKey(name: "Enter"))
    try await until { asked.last == students[2] }
    #expect(!grid.isBusy)
    // On a score Return is the page's, as before.
    grid.show(page.shown, over: GridOver(place: Rules.Place(row: 2, column: 0)))
    #expect(!grid.opensNameMenu(GridKey(name: "Enter")))
    // A screen reader's Show Menu on the name's cell.
    let cell = try #require(grid.cells.accessibilityCell(forColumn: 0, row: 3) as? GridElement)
    #expect(cell.accessibilityPerformShowMenu())
    try await until { asked.last == students[3] }
  }

  @Test func theMenuOnANameIsOneOfApplesWithListsAndCounts() async throws {
    let page = try await GradebookOpened.open(mac)
    let found = try await withBlanks(page)
    let (row, menu) = (found.row, found.menu)
    var chosen: [String] = []
    let lines = LineMenu { chosen.append($0) }
    let made = lines.menu(menu)
    #expect(made.items.filter(\.isSeparatorItem).count == menu.groups.count - 1)
    // A line that opens a list has the list beside it, and its lines say how many cells they mark.
    let marks = try #require(made.items.first { $0.title == "Mark Missing" })
    let all = try #require(marks.submenu?.items.first)
    #expect(marks.hasSubmenu && marks.image != nil)
    #expect(all.title == "All Blank Cells" && all.isEnabled && all.badge != nil)
    lines.pick(all)
    #expect(chosen == ["missing All Blank Cells"])
    // With nothing to mark, a line is grey.
    let clear = try #require(made.items.first { $0.title == "Clear" }?.submenu?.items.first { $0.title == "All Late" })
    let late = try line(menu, "clear", "All Late")
    #expect(clear.isEnabled == (late.count ?? 0 > 0))
    #expect(row.only.isEmpty)
  }

  @Test func theCardOnANameSaysWhatThePageRulesGive() async throws {
    let page = try await GradebookOpened.open(mac)
    let student = page.shown.sheet.rows[0].student
    let card = try #require(await page.model.nameCard(student.id, page.desk))
    // D4 D5: the grade in words, a share and a gain for each row, and the card's own words.
    #expect(!card.grade.isEmpty && card.missingHead == "Missing Work")
    #expect(card.shares.count == card.said.categories.count && card.gains.count == card.said.missing.count)
    #expect(card.places.count == card.said.line.count && card.lineSize.width == 104 && card.lineSize.height == 34)
    // It is the web card's width, and as tall as what it says.
    let size = NSHostingView(rootView: NameCard(name: student.name, card: card)).fittingSize
    #expect(size.width == NameCard.width && size.height > 60)
  }

  @Test func theCardShowsAfterARestOrAtOnceByKeyAndAMenuOrEscapePutsItAway() async throws {
    let page = try await GradebookOpened.open(mac)
    let grid = GridScroll(page.shown, corner: NSView())
    grid.frame = NSRect(x: 0, y: 0, width: 1200, height: 700)
    GridBox.wire(grid, to: page.model, page.desk)
    grid.cards.pause = .milliseconds(40)
    let (first, second) = (try #require(grid.name(in: 0)), try #require(grid.name(in: 1)))
    // D4: not at once, so moving across the names doesn't flash cards. Another name puts it away and shows its own.
    grid.cards.rest(on: first)
    #expect(grid.cards.shown == nil)
    try await until { grid.cards.shown?.name == first }
    grid.cards.rest(on: second)
    #expect(grid.cards.shown == nil)
    try await until { grid.cards.shown?.name == second }
    // Put away, it stays away until the pointer has left the name.
    grid.cards.close()
    grid.cards.rest(on: second)
    try await Task.sleep(for: .milliseconds(150))
    #expect(grid.cards.shown == nil)
    // The pointer itself: on a name it rests, and off the names it leaves.
    let onName = grid.people.convert(NSPoint(x: 20, y: 2.5 * page.shown.layout.row), to: nil)
    grid.hover(onName)
    try await until { grid.cards.shown?.name.row == 2 }
    grid.hover(nil)
    #expect(grid.cards.shown == nil)
    // A key that lands on a name shows its card at once; a click that chooses one shows none.
    let name = { (row: Double) in GridOver(place: Rules.Place(row: row, column: Double(GridLayout.name))) }
    grid.cards.byKey = true
    grid.show(page.shown, over: name(3))
    try await until { grid.cards.shown?.name.row == 3 }
    grid.send(GridKey(name: "Escape"))
    #expect(grid.cards.shown == nil)
    grid.cards.byKey = false
    grid.show(page.shown, over: name(4))
    try await Task.sleep(for: .milliseconds(150))
    #expect(grid.cards.shown == nil)
  }

  @Test func theCardSitsUnderTheNameOrOverItWhereThereIsNoRoom() {
    let (size, screen) = (NSSize(width: 296, height: 200), NSRect(x: 0, y: 0, width: 1440, height: 900))
    let high = NSRect(x: 100, y: 500, width: 200, height: 40)
    #expect(CardPanel.origin(size, by: high, in: screen) == NSPoint(x: 108, y: 296))
    let low = NSRect(x: 100, y: 150, width: 200, height: 40)
    #expect(CardPanel.origin(size, by: low, in: screen) == NSPoint(x: 108, y: 194))
  }
}
