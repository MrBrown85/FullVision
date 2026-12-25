import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Missing, Excused and Late in the Grader.
extension GraderTests {
  @Test("M3 M7 M8: a status goes on beside a score just typed, greys the grading, and comes off")
  func givesAStatus() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, Self.points)
    try page.press("5")
    try await until { grader.typed != nil && page.spoken.canPress(Rules.GraderLabels.missing) }
    try page.spoken.press(Rules.GraderLabels.missing)
    try await until { try await page.saved(0, Self.points).status == .missing }
    try await page.settle()
    #expect(try await page.saved(0, Self.points).points == 5)
    #expect(grader.shown.isLocked && grader.shown.grade?.words == "Missing · 5 of 10")
    try page.press("9")
    try page.spoken.press(Rules.GraderLabels.missing)
    try await until { try await page.saved(0, Self.points).status == nil }
    try await page.settle()
    #expect(try await page.saved(0, Self.points).points == 5 && !grader.shown.isLocked)
  }

  @Test("Excused on a rubric takes no level from a key or a press, and stepping keeps the card")
  func locksARubric() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let before = try await page.saved(0, Self.rubric)
    let grader = try await page.open(0, Self.rubric)
    try page.spoken.press(Rules.GraderLabels.excused)
    try await until { grader.shown.isLocked }
    try page.press("1", "+", "ArrowRight")
    try await until { try grader.shown.cell == page.at(1, Self.rubric).cell }
    #expect(try await page.saved(0, Self.rubric).levels == before.levels)
    let first = try #require(grader.shown.cards.first).rowId
    #expect(grader.focus == .card(first))
  }

  @Test("M6: Missing on a rubric greys its levels, and one more press gives them back as they were")
  func missesARubric() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let was = try await page.saved(0, Self.rubric).levels
    let grader = try await page.open(0, Self.rubric)
    try page.spoken.press(Rules.GraderLabels.missing)
    try await until { grader.shown.isLocked }
    #expect(try await page.saved(0, Self.rubric).status == .missing)
    try page.press("1")
    // Past what the rules take for the second half of a double press.
    try await Task.sleep(for: .milliseconds(400))
    try await until { page.spoken.canPress(Rules.GraderLabels.missing) }
    try page.spoken.press(Rules.GraderLabels.missing)
    try await until { !grader.shown.isLocked }
    let now = try await page.saved(0, Self.rubric)
    #expect(now.status == nil && now.levels == was && !was.isEmpty)
  }
}
