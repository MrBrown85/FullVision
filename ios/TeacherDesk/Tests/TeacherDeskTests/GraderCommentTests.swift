import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The Overall Comment: whose it is, when it is saved, and the room it takes.
extension GraderTests {
  @Test("N9 T10: a comment is saved while typing rests; Escape keeps the words")
  func savesAComment() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(1, Self.rubric)
    grader.focus = .box(.comment)
    try await until { grader.editor != nil }
    try page.press("H", "i")
    try await until { try await page.saved(1, Self.rubric).comment.hasSuffix("Hi") }
    try page.press("!", "Escape")
    try await until { try await page.saved(1, Self.rubric).comment.hasSuffix("Hi!") }
  }

  @Test("N9: Tab into a comment goes to the end of it, so typing adds to it")
  func addsToAComment() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let cell = try page.at(0, Self.points).cell
    _ = try await page.desk.door.rules.commentLeft(cell, text: "Good work")
    let grader = try await page.open(0, Self.points)
    try page.press("Tab", ".")
    try await until { grader.typed != nil }
    await grader.finish()
    #expect(try await page.desk.door.readMark(cell).comment == "Good work.")
    try page.press("8", "Tab")
  }

  @Test("N9 U6: leaving a comment that is saved already doesn't write over a newer one from another device")
  func leavesANewerComment() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, Self.rubric)
    let cell = grader.shown.cell
    grader.focus = .box(.comment)
    try await until { grader.editor != nil }
    try page.press("H", "i")
    try await until { try await page.desk.door.readMark(cell).comment.hasSuffix("Hi") }
    try await page.run(
      "saveScoreComment('sci8', '\(cell.studentId.rawValue)', '\(Self.rubric)', 'From the iPad')")
    grader.focus = .page
    await grader.finish()
    try await page.settle()
    #expect(try await page.desk.door.readMark(cell).comment == "From the iPad")
    #expect(grader.text(in: .comment) == "From the iPad")
  }

  @Test("C11 C12: a comment goes to the student it was typed for, and Undo doesn't bring it back in the next one's box")
  func keepsCommentsApart() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let next = try await page.saved(2, Self.points).comment
    let grader = try await page.open(1, Self.points)
    grader.focus = .box(.comment)
    try await page.settle()
    try page.press("O", "h", "Enter", "a")
    try await until { grader.typed?.text.hasSuffix("Oh\na") == true }
    // What › does. Pressing it here would stop the tests: AppKit waits for a mouse on a button in two halves.
    grader.step(\.next)
    try await until { try grader.shown.cell == page.at(2, Self.points).cell }
    try await page.settle()
    grader.focus = .box(.comment)
    try await page.settle()
    try page.edit("undo")
    try await page.settle()
    #expect(try await page.saved(1, Self.points).comment.hasSuffix("Oh\na"))
    #expect(try await page.saved(2, Self.points).comment == next && grader.text(in: .comment) == next)
  }

  @Test("T10: Escape out of a comment goes back to the card it came from, so 1 to 4 grade it")
  func goesBackToTheCard() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, Self.rubric)
    let second = grader.shown.cards[1].rowId
    try page.press("ArrowDown")
    try await until { grader.focus == .card(second) }
    grader.focus = .box(.comment)
    try await page.settle()
    try page.press("a", "Escape", "1")
    try await until { try await page.saved(0, Self.rubric).levels[second]?.level == 1 }
  }

  @Test("T17: Tab goes from a score to the comment, and both are saved")
  func savesAScoreAndItsComment() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, Self.points)
    try page.press("9", "Tab")
    try await until { grader.focus == .box(.comment) }
    try await until { try await page.saved(0, Self.points).points == 9 }
    try await page.settle()
    try page.press("a", "Enter", "b", "Enter", "c", "Enter", "d")
    try await until { try await page.saved(0, Self.points).comment.hasSuffix("a\nb\nc\nd") }
  }

  @Test("C11: words that match what another box held, or what this one held before, are saved all the same")
  func savesMatchingWords() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, Self.points)
    let place = grader.place
    grader.type("5", was: "8", in: .score, on: place)
    // Before the score has been saved. It was 8.
    grader.type("8", was: "", in: .comment, on: place)
    await grader.finish()
    let (points, comment) = (try await page.saved(0, Self.points).points, try await page.saved(0, Self.points).comment)
    #expect(points == 5 && comment == "8")
    grader.type("6", was: "5", in: .score, on: place)
    grader.leave()
    grader.type("5", was: "6", in: .score, on: place)
    await grader.finish()
    #expect(try await page.saved(0, Self.points).points == 5)
  }

  @Test("P1: a comment typed for a pair is no one's once someone new is in it, and that is said")
  func savesNothingToANewPair() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let students = page.grid.shown.sheet.rows.map(\.student.id.rawValue)
    let rows = try ["st16", "st17", "st18"].map { try #require(students.firstIndex(of: $0)) }
    let comments = {
      var all: [String] = []
      for row in rows { all.append(try await page.saved(row, "sci8a21").comment) }
      return all
    }
    let was = try await comments()
    let grader = try await page.open(rows[1], "sci8a21")
    grader.focus = .box(.comment)
    try await page.settle()
    try page.press("H", "i")
    try await until { grader.typed?.text.hasSuffix("Hi") == true }
    try await page.run(
      """
      saveAssessments('sci8', getAssessments('sci8').map(a =>
        a.id === 'sci8a21' ? { ...a, collaboration: 'pair', pairs: [['st16', 'st17', 'st18']] } : a))
      """)
    grader.focus = .page
    try await page.isClosed()
    try await until { page.grid.model.said?.words == Rules.GraderLabels.notSaved }
    #expect(try await comments() == was)
  }
}
