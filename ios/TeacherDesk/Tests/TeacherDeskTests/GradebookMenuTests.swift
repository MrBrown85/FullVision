import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The menus on a score and on a title, and Return under a title, in the Mac's Gradebook: their lines, and what a line
/// does, are the page rules' (model/menuActs.ts).
@MainActor
struct GradebookMenuTests {
  let mac: OneMac

  init() throws { mac = try OneMac() }

  private func opened(_ view: Rules.View = .scores) async throws -> GradebookOpened {
    try await .open(mac, view)
  }

  @Test func theMenuOnAScoreDoesWhatItsLinesSay() async throws {
    let page = try await opened()
    let (desk, model) = (page.desk, page.model)
    let column = try page.column(.levels)
    let at = Rules.Place(row: 0, column: Double(column))
    model.choose(at)
    model.type("3", desk)
    try await until { model.box != nil }
    model.endBox("3", isTyped: true, key: "", shift: false, desk)
    try await until { model.box == nil }
    // F1: the lines, less Add Observation, which the Mac does not have yet.
    var menu = await model.cellMenu(at: at, desk)
    #expect(menu.groups.first?.map(\.name) == ["Edit Score", "Clear Score"])
    #expect(menu.groups.joined().contains { $0.name == "Mark Missing" })
    #expect(!menu.groups.joined().contains { $0.id == "observe" })
    // F3: a status goes on, its line turns to taking it off, and choosing it again does.
    model.choose(.missing, at: at, desk)
    try await until { try await page.score(0, column).kind == .status }
    menu = await model.cellMenu(at: at, desk)
    #expect(menu.groups.joined().contains { $0.name == "Undo Missing" })
    model.choose(.missing, at: at, desk)
    try await until { try await page.score(0, column).level == 3 }
    // F1: Edit Score opens the box on the score. F2: Clear Score offers it back.
    model.choose(.edit, at: at, desk)
    try await until { model.box != nil }
    #expect(model.box?.box.selects == true && model.box?.box.text == "3")
    model.endBox("3", isTyped: true, key: "Escape", shift: false, desk)
    model.choose(.clear, at: at, desk)
    try await until { model.told != nil }
    #expect(try await page.score(0, column).kind == Door.CellShown.Kind.none)
    model.takeBack(desk)
    try await until { try await page.score(0, column).level == 3 }
    // The lines as one of Apple's menus: a thin line between groups, and a line that can't be chosen says why.
    model.choose(.clear, at: at, desk)
    try await until { try await page.score(0, column).kind == Door.CellShown.Kind.none }
    var chosen: [String] = []
    let lines = LineMenu { chosen.append($0) }
    let made = lines.menu(await model.cellMenu(at: at, desk))
    #expect(made.items.filter(\.isSeparatorItem).count == menu.groups.count - 1)
    let clear = try #require(made.items.first { $0.title == "Clear Score" })
    #expect(!clear.isEnabled && clear.toolTip == "There is no score to clear.")
    let edit = try #require(made.items.first)
    #expect(edit.isEnabled && edit.image != nil)
    lines.pick(edit)
    #expect(chosen == ["edit"])
  }

  @Test func theMenuOnATitleMarksBlanksAndOffersThemBack() async throws {
    let page = try await opened()
    let (desk, model) = (page.desk, page.model)
    // A column with a blank cell in it.
    let column = try #require(
      page.shown.layout.columns.indices.first { column in
        page.shown.sheet.rows.contains { $0.marks[page.shown.layout.columns[column].piece].shown.kind == .none }
      })
    let work = try #require(model.work(under: column, desk))
    #expect(work.shown.count == 27)
    let menu = await model.titleMenu(work, desk)
    let names = menu.groups.joined().map(\.name)
    #expect(names.contains("Mark Blank Cells Missing") && names.contains("Edit Assessment Details"))
    #expect(!names.contains("View Class Results"))
    func blanks() async throws -> Int {
      await model.read(desk)
      return page.shown.sheet.rows.count { $0.marks[page.shown.layout.columns[column].piece].shown.kind == .none }
    }
    let before = try await blanks()
    // G8: every blank cell on screen is marked, and the message offers them back.
    #expect(await model.choose(.missing, on: work, desk) == false)
    #expect(model.told?.words == "\(before) blank \(before == 1 ? "cell" : "cells") marked Missing")
    #expect(try await blanks() == 0)
    model.takeBack(desk)
    try await until { try await blanks() == before }
    // G5: Edit Assessment Details is the screen's to open.
    #expect(await model.choose(.edit, on: work, desk))
  }

  @Test func returnUnderATitleInCompetenciesAsksFirstAndSaysWho() async throws {
    let page = try await opened(.competencies)
    let (desk, model) = (page.desk, page.model)
    let at = try #require(page.shown.sheet.pieces.firstIndex { !$0.returns.isEmpty })
    #expect(page.shown.sheet.pieces[at].returns == "Return 2 Graded")
    let grid = GridScroll(page.shown, corner: NSView())
    grid.frame = NSRect(x: 0, y: 0, width: 1200, height: 700)
    GridBox.wire(grid, to: model, desk)
    // The button is under the title, inside its heading, and a click on it is the button's.
    let button = try #require(GridHeadings.returnBox(page.shown, at: at))
    let column = try #require(page.shown.layout.column(at: button.midX))
    #expect(button.height == 22 && button.maxY < page.shown.layout.head - GridHeadings.codes)
    let onButton = grid.heads.convert(NSPoint(x: button.midX, y: button.midY), to: nil)
    #expect(grid.hit(onButton) == .returns(piece: at, column: column))
    // A screen reader is given it too, and pressing it there asks the same question.
    let spoken = try #require(grid.heads.accessibilityChildren()?.first as? GridElement)
    #expect(spoken.accessibilityLabel()?.hasPrefix("Return 2 Graded, ") == true)
    #expect(spoken.accessibilityPerformPress())
    try await until { model.asked != nil }
    let asked = try #require(model.asked)
    #expect(asked.question.title == "Return 2 Grades Now?" && asked.question.yes == "Return 2 Graded")
    #expect(asked.question.message.contains("Liv and Maya"))
    // Yes returns them, and the button goes with the last draft.
    await asked.yes()
    await model.read(desk)
    #expect(page.shown.sheet.pieces.allSatisfy { $0.returns.isEmpty })
    #expect(GridHeadings.returnBox(page.shown, at: at) == nil)
  }
}
