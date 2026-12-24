import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Print from the Grader's ⋯ on the Mac. Line U1 of docs/plans/grader-parity.md.
@MainActor @Suite(.serialized)
struct PrintFromGraderTests {
  @Test("U1: Print opens over the Grader on this student alone, with the score just typed saved, and closes back to it")
  func printsTheStudentOnScreen() async throws {
    let page = try await GraderInWindow(try OneMac())
    defer { page.close() }
    let grader = try await page.open(1, GraderTests.points)
    try page.press("7")
    try await until { grader.text(in: .score) == "7" }
    grader.print()
    try await until { page.sheet?.attachedSheet?.isVisible == true }
    #expect(try await page.saved(1, GraderTests.points).points == 7)
    let box = PrintRubricsModel(try #require(grader.printing), page.desk)
    defer { box.close() }
    try await until {
      await box.read()
      return box.box != nil
    }
    #expect(box.wanted?.picked == [try page.at(1, GraderTests.points).cell.studentId])
    #expect(box.box?.pages == 1)
    grader.printing = nil
    try await until { page.sheet?.attachedSheet == nil }
    #expect(page.sheet?.isVisible == true && page.grader === grader)
  }
}
