import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The menus of Scores in Competencies, in the Mac's Gradebook (docs/plans/gradebook-parity.md, H16 and H17).
@MainActor @Suite(.inTime)
struct GradebookKeysProofTests {
  let mac: OneMac
  init() throws { mac = try OneMac() }

  private func place(_ row: Int, _ column: Int) -> Rules.Place {
    Rules.Place(row: Double(row), column: Double(column))
  }

  // H16: the menu on a score marks it Missing and clears it, as in Scores, and Undo brings it back.
  @Test func aScoresMenuMarksAndClearsIt() async throws {
    let page = try await GridInWindow(mac, .competencies)
    let column = try page.column("sci8-quiz-growth-explain")
    let at = place(2, column)
    page.model.choose(at)
    try await page.press("3")
    func choose(_ action: Rules.CellAction, at place: Rules.Place) async throws {
      page.grid.menus.cellChose(action, try page.score(place))
      try await page.settle()
    }
    func text() -> String? { page.sheet.rows[2].scores[column].level?.text }
    try await choose(.missing, at: at)
    #expect(page.mark(2, column).shown.text == "M")
    try await choose(.missing, at: at)
    #expect(text() == "3")
    try await choose(.clear, at: at)
    #expect(page.mark(2, column).shown.kind == .none)
    page.model.takeBack()
    try await page.settle()
    #expect(text() == "3")
  }

  // H17: the menu on a title marks its blank cells Missing, as in Scores, and Undo brings them back.
  @Test func aTitlesMenuMarksItsBlanks() async throws {
    let page = try await GridInWindow(mac, .competencies)
    let layout = page.page.shown.layout
    let code = try page.column("sci8-quiz-growth-explain") + 1
    let blanks = page.sheet.rows.count { $0.marks[layout.columns[code].piece].shown.kind == .none }
    page.grid.menus.titleChose(.missing, try page.work(code))
    try await until { page.model.told != nil }
    try await page.settle()
    #expect(blanks > 0 && page.sheet.rows.allSatisfy { $0.marks[layout.columns[code].piece].shown.kind != .none })
    page.model.takeBack()
    try await page.settle()
    #expect(page.sheet.rows.count { $0.marks[layout.columns[code].piece].shown.kind == .none } == blanks)
  }
}
