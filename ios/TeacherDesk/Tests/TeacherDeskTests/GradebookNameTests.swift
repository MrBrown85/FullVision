import AppKit
import Foundation
import SwiftUI
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// A student's name in the Mac's Gradebook: the menu on it. What a line of it does is the page rules' (model/nameActs.ts).
@MainActor @Suite(.inTime)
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
      let asked = try #require(page.model.nameRow(row.student.id))
      let menu = await page.model.nameMenu(asked)
      if try line(menu, "missing", "All Blank Cells").count ?? 0 > 0 {
        return Asked(row: asked, menu: menu, name: row.student.name)
      }
    }
    throw CancellationError()
  }

  @Test func theMenuOnANameMarksTheWorkOnScreen() async throws {
    let page = try await GradebookOpened.open(mac)
    let model = page.model
    let found = try await withBlanks(page)
    let (row, menu, name) = (found.row, found.menu, found.name)
    // D9: every blank cell on screen is marked Missing, and the message offers them back.
    let all = try line(menu, "missing", "All Blank Cells")
    let blanks = try #require(all.count)
    model.choose(name: all.id, on: row)
    try await until { model.told != nil }
    var after = await model.nameMenu(row)
    #expect(try line(after, "missing", "All Blank Cells").isOff)
    // D14: Undo Last Marking puts the blanks back.
    model.choose(name: "undo", on: row)
    try await until {
      after = await model.nameMenu(row)
      return try line(after, "missing", "All Blank Cells").count == blanks
    }
    // D10 D11: Excuse takes the blank and the Missing cells, and Clear takes every Excused off the row again.
    let both = try line(after, "excuse", "Blank and Missing Cells")
    let cells = try #require(both.count)
    model.choose(name: both.id, on: row)
    try await until { model.told?.words == "\(cells) cells marked Excused for \(name)" }
    after = await model.nameMenu(row)
    let excused = try line(after, "clear", "All Excused")
    #expect(try #require(excused.count) >= cells)
    model.choose(name: excused.id, on: row)
    try await until { model.told?.words.hasPrefix("Excused cleared from ") == true }
    after = await model.nameMenu(row)
    #expect(try line(after, "clear", "All Excused").isOff)
  }
}
