import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The menus on a score and on a title, and Return under a title, in the Mac's Gradebook: what a line does is the
/// page rules' (model/menuActs.ts).
@MainActor @Suite(.inTime)
struct GradebookMenuTests {
  let mac: OneMac

  init() throws { mac = try OneMac() }

  private func opened(_ view: Rules.View = .scores) async throws -> GradebookOpened {
    try await .open(mac, view)
  }

  @Test func theMenuOnAScoreDoesWhatItsLinesSay() async throws {
    let page = try await opened()
    let model = page.model
    let column = try page.column(.levels)
    let at = Rules.Place(row: 0, column: Double(column))
    model.choose(at)
    model.type("3")
    try await until { model.box != nil }
    model.endBox("3", isTyped: true, key: "", shift: false)
    try await until { model.box == nil }
    // F3: a status goes on, and choosing it again takes it off.
    model.choose(.missing, at: at)
    try await until { try await page.score(0, column).kind == .missing }
    model.choose(.missing, at: at)
    try await until { try await page.score(0, column).level == 3 }
    model.choose(.clear, at: at)
    try await until { try await page.score(0, column).kind == Door.CellShown.Kind.none && model.told != nil }
    model.takeBack()
    try await until { try await page.score(0, column).level == 3 }
  }

  @Test func theMenuOnATitleMarksBlanksAndOffersThemBack() async throws {
    let page = try await opened()
    let model = page.model
    // A column with a blank cell in it.
    let column = try #require(
      page.shown.layout.columns.indices.first { column in
        page.shown.sheet.rows.contains { $0.marks[page.shown.layout.columns[column].piece].shown.kind == .none }
      })
    let work = try #require(model.shown?.work(under: column))
    func blanks() async throws -> Int {
      await model.read()
      return page.shown.sheet.rows.count { $0.marks[page.shown.layout.columns[column].piece].shown.kind == .none }
    }
    let before = try await blanks()
    // G8: every blank cell on screen is marked, and the message offers them back.
    await model.choose(.missing, on: work)
    #expect(try await blanks() == 0)
    model.takeBack()
    try await until { try await blanks() == before }
  }

  @Test func returnUnderATitleInCompetenciesAsksFirst() async throws {
    let page = try await opened(.competencies)
    let model = page.model
    try #require(page.shown.sheet.pieces.contains { !$0.returns.isEmpty })
    let grid = GridScroll(page.shown, page.model, corner: NSView())
    grid.frame = NSRect(x: 0, y: 0, width: 1200, height: 700)
    let spoken = try #require(grid.heads.accessibilityChildren()?.first as? GridElement)
    #expect(spoken.accessibilityPerformPress())
    try await until { model.asked != nil }
    let asked = try #require(model.asked)
    // Yes returns them.
    await asked.yes()
    await model.read()
    #expect(page.shown.sheet.pieces.allSatisfy { $0.returns.isEmpty })
  }
}
