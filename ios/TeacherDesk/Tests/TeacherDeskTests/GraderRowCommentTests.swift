import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// A comment on one criterion or competency.
extension GraderTests {
  @Test("L7 N1 N2 N3 N4 N7: a criterion's comment saves when left, outlasts its level's Undo, and shuts for the next")
  func commentsOnACriterion() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, Self.rubric)
    let (first, second) = (grader.shown.cards[0], grader.shown.cards[1])
    let (one, two) = (Grader.Box.row(first.rowId, .comment), Grader.Box.row(second.rowId, .comment))
    let spoken = "Comment on \(first.name)"
    let was = try await page.saved(0, Self.rubric).levels
    try page.spoken.press(spoken)
    try await until { grader.focus == .box(one) && grader.editor != nil }
    try page.press(" ", "O", "k", " ")
    try await until { grader.text(in: one) == " Ok " && page.spoken.canPress("Comment on \(second.name)") }
    try page.spoken.press("Comment on \(second.name)")
    try await until { grader.focus == .box(two) && grader.shown.cards[0].comments[0].text == "Ok" }
    try await page.settle()
    // Both are open. Undo in the second doesn't reach what was typed in the first.
    try page.press("N", "o", "Enter", "w")
    try await until { grader.text(in: two) == "No\nw" }
    for _ in 0..<4 { try page.edit("undo") }
    try await page.settle()
    #expect(grader.text(in: one) == "Ok" && grader.text(in: two).isEmpty)
    try page.press("Y", "Escape")
    try await until { grader.focus == .card(second.rowId) && grader.shown.cards[1].comments[0].text == "Y" }

    try page.press("ArrowUp", "1")
    try await until { try await page.saved(0, Self.rubric).levels != was }
    try page.edit("undo")
    try await until { try await page.saved(0, Self.rubric).levels == was }
    try await page.settle()
    #expect(grader.text(in: one) == "Ok")
    try page.spoken.press(spoken)
    try await page.settle()

    // The next student's are shut and empty. Back on the first, a press on the words opens them, and typing adds.
    try page.press("ArrowRight")
    try await until { try grader.shown.cell == page.at(1, Self.rubric).cell }
    try await page.settle()
    #expect(!grader.isCommenting(second) && grader.text(in: two).isEmpty)
    try page.press("ArrowLeft")
    try await until { try grader.shown.cell == page.at(0, Self.rubric).cell }
    try await page.settle()
    try page.spoken.press("Ok")
    try await until { grader.focus == .box(one) && grader.editor?.selectedRange().location == 2 }
    try page.press("!")
    try await until { grader.text(in: one) == "Ok!" }
    for _ in 0..<3 { try page.press("Backspace") }
    try page.press("Escape")
    try await until { grader.shown.cards[0].comments[0].text.isEmpty }
  }

  @Test("L18 N5: a single-point row has Work On and Went Beyond, and Missing takes neither")
  func commentsOnASinglePoint() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, "sci8a18")
    let card = try #require(grader.shown.cards.first)
    let boxes = card.comments.map { Grader.Box.row(card.rowId, $0.which) }
    let was = boxes.map(grader.text)
    for (box, letter) in zip(boxes, ["a", "b"]) {
      grader.focus = .box(box)
      try await page.settle()
      grader.startAtTheEnd()
      try page.press(letter)
      try await until { grader.typed?.box == box }
    }
    try page.press("Escape", "ArrowRight")
    try await until { try grader.shown.cell == page.at(1, "sci8a18").cell }
    try page.press("ArrowLeft")
    try await until { try grader.shown.cell == page.at(0, "sci8a18").cell }
    #expect(boxes.map(grader.text) == [was[0] + "a", was[1] + "b"])
    try await until { page.spoken.canPress(Rules.GraderLabels.missing) }
    try page.spoken.press(Rules.GraderLabels.missing)
    try await until { grader.shown.isLocked }
    grader.focus = .box(boxes[0])
    try await page.settle()
    #expect(grader.editor == nil)
  }
}
