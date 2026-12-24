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

  @Test("N36: under the Note for the Report is the sentence it makes, and how to start it when it isn't used")
  func readsTheReportNote() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, Self.rubric)
    try page.spoken.press(Rules.GraderLabels.reportNote)
    try await page.settle()
    grader.focus = .box(.reportNote)
    try await until { grader.editor != nil }
    let says = { (words: String) in page.spoken.words.contains { $0.contains(words) } }
    grader.editor?.insertText("compared two sources", replacementRange: NSRange(location: 0, length: 0))
    try await until { says(Rules.GraderLabels.noteReads) && says("compared two sources") }
    try await until { !says(Rules.GraderLabels.noteUnused) }
    grader.editor?.insertText("very well ", replacementRange: NSRange(location: 0, length: 0))
    try await until { says(Rules.GraderLabels.noteUnused) }
  }

  @Test("N22: Edit Comments in the Bank saves what is typed and opens the rubric over the Grader")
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
    #expect(grader.saved(in: .row(card.rowId, .comment)).hasSuffix("Hi"))
    try page.question?.press("Cancel")
    try await until { grader.editingRubric == nil && page.sheet?.attachedSheet == nil }
    #expect(page.sheet != nil && page.grader === grader)
  }

  @Test(
    "K12: a click on a transcript's line plays from it, and words selected in one can be commented on, playing nothing")
  func selectsSpokenWords() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open("sci8a5") { $0.recording?.parts.isEmpty == false }
    let listening = grader.work.listening
    try await until { listening.shown?.card != nil }
    let part = try #require(listening.shown?.card?.parts.first?.id)
    let door = page.desk.door
    let lines = [
      Door.TranscriptLine(at: 1000, part: part, text: "The plates move"),
      Door.TranscriptLine(at: 5000, part: part, text: "And the rock slips"),
    ]
    #expect(try await door.keepTranscript(grader.shown.workCell, language: .en, lines: lines) == "")
    try await door.keepTranscriptOpen(true)
    let shown: () -> [SpokenWords.Line] = { page.sheet?.contentView?.all(SpokenWords.Line.self) ?? [] }
    try await until { shown().count == 2 }
    #expect(!page.spoken.canPress(Rules.GraderLabels.commentOnWords))
    let first = try #require(shown().first)
    first.setSelectedRange(NSRange(location: 4, length: 6))
    try await until { page.spoken.canPress(Rules.GraderLabels.commentOnWords) }
    #expect(!listening.isPlaying && listening.at == 0)
    shown().last?.press()
    try await until { listening.at >= 5000 }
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
