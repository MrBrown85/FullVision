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

  @Test("N22: Edit Comments in the Bank saves the comment being typed first")
  func editsTheBank() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, Self.rubric)
    let card = try #require(grader.shown.cards.first)
    _ = try await grader.rules.bankAdded(grader.shown.cell, rowId: card.rowId, typed: "Kept for next time")
    grader.comment(on: card)
    try await until { grader.editor != nil && page.spoken.canPress(Rules.GraderLabels.bank) }
    try page.press("H", "i")
    try page.spoken.press(Rules.GraderLabels.bank)
    let popover = { page.sheet?.childWindows?.first { "\(type(of: $0))".contains("Popover") } }
    try await until { popover().map { SpokenWindow(reading: $0).canPress(Rules.GraderLabels.editComments) } == true }
    try SpokenWindow(reading: try #require(popover())).press(Rules.GraderLabels.editComments)
    try await until { page.question?.canPress("Cancel") == true }
    #expect(try await page.storedComment(grader.shown.cell, card.rowId).hasSuffix("Hi"))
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

  @Test("G6: a comment on writing is stored with the line Shift and Return started, and an empty new one is not")
  func keepsACommentOfTwoLines() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open("sci8a4") { $0.takesPins && !$0.writings.isEmpty }
    page.window.gives(try #require(page.sheet))
    let words = { page.sheet?.contentView?.all(WritingTextView.self).first }
    try await until { words()?.pins?.shown != nil }
    let stored = { try await page.desk.door.engine.call("localStorage.getItem('gb-student-writing-sci8')") ?? "" }
    let was = try await stored()
    for typed in ["", "ab"] {
      let view = try #require(words())
      view.setSelectedRange(NSRange(location: 0, length: 10))
      try #require(view.pinSelected())
      try await until { grader.work.isWriting }
      let boxes = page.sheet?.contentView?.all(NSTextField.self).filter(\.isEditable).map(\.placeholderString) ?? []
      let pins = view.pins
      try #require(
        grader.work.isWriting,
        "\(pins?.isWriting ?? false) \(pins?.cards.count ?? -1) \(boxes) \(String(describing: grader.work.look.laid?.cards)) \(String(describing: page.sheet?.firstResponder))"
      )
      for letter in typed { try page.press(String(letter)) }
      if !typed.isEmpty {
        try page.press(["Enter"], with: .shift)
        try page.press("c")
      }
      try await page.settle()
      try page.press("Enter")
      try await until { !grader.work.isWriting }
      try await page.settle()
      #expect((try await stored() == was) == typed.isEmpty)
    }
    #expect(try await stored().contains(#""ab\nc""#))
  }
}
