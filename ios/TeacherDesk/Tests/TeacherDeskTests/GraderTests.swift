import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The Grader on the Mac, opened from a score and worked by the keyboard: lines of docs/plans/grader-parity.md.
@MainActor
struct GraderTests {
  let mac: OneMac
  init() throws { mac = try OneMac() }

  @Test("A1 A11 A12 A16 C14 T1 T5: a score opens it, 1 to 4 pick, → goes on, and it closes on that student's cell")
  func gradesOneAfterAnother() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, "sci8a3")
    let row = try #require(grader.shown.cards.first).rowId
    #expect(grader.focus == .card(row))
    try page.press("2", "ArrowRight", "3")
    try await until { try await page.saved(1, "sci8a3").levels[row]?.level == 3 }
    #expect(try await page.saved(0, "sci8a3").levels[row]?.level == 2)
    #expect(grader.shown.cell == (try page.at(1, "sci8a3")).cell && grader.focus == .card(row))
    try page.press("Escape")
    try await until { page.sheet == nil }
    #expect(page.grid.model.chosen == .score(try page.at(1, "sci8a3")))
    #expect(page.window.firstResponder === page.grid)
  }
}
