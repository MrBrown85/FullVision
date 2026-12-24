import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// How much a box holds, and that nothing typed in one is lost.
extension GraderTests {
  @Test("N35: the Note for the Report takes 300 characters and no more as it is typed, and Return saves it")
  func holdsTheReportNote() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, Self.rubric)
    let cell = grader.shown.cell
    let kept: () async throws -> String? = {
      try await page.desk.door.engine.value(
        String.self,
        "getScoreReportNote('sci8', '\(cell.studentId.rawValue)', '\(cell.assessmentId.rawValue)') ?? ''")
    }
    try page.spoken.press(Rules.GraderLabels.reportNote)
    try await page.settle()
    grader.focus = .box(.reportNote)
    try await until { grader.editor != nil && grader.focus == .box(.reportNote) }
    let editor = try #require(grader.editor)
    editor.selectAll(nil)
    editor.insertText(String(repeating: "a", count: 298) + "z", replacementRange: editor.selectedRange())
    try await until { grader.text(in: .reportNote).count == 299 }
    editor.setSelectedRange(NSRange(location: 299, length: 0))
    try page.press("b", "c", "d")
    let full = String(repeating: "a", count: 298) + "zb"
    try await until { grader.text(in: .reportNote) == full && grader.editor?.string == full }
    // In the middle of a full note, a letter doesn't push out the last one.
    grader.editor?.setSelectedRange(NSRange(location: 5, length: 0))
    try page.press("X")
    try await page.settle()
    #expect(grader.text(in: .reportNote) == full && grader.editor?.string == full)
    try page.press("Enter")
    try await until { try await kept() == full }
    #expect(grader.focus != .box(.reportNote) && page.sheet != nil && grader.shown.cell == cell)
  }

  @Test(
    "What doesn't fit in a box is left out where it was typed, and what was there stays",
    arguments: [
      ("ab", "abWXYZ", "abWXY"), ("abcde", "abQQcde", "abcde"), ("abcdefg", "abcdef", "abcdef"),
      ("abcdefg", "abcXdefg", "abcdefg"), ("abcd", "ab😀cd", "abcd"), ("aaaaa", "aaaaaa", "aaaaa"),
      ("abcde", "aWXYZVe", "aWXYe"),
    ])
  func fitsWhatIsTyped(_ was: String, _ typed: String, _ fits: String) {
    #expect(typed.fitted(in: 5, over: was) == fits)
  }
}
