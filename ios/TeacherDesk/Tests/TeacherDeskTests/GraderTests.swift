import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The Grader on the Mac, opened from a score and worked by the keyboard and by what VoiceOver presses. What was saved is
/// read back each time. Lines of docs/plans/grader-parity.md. One at a time: with two Graders up, SwiftUI takes the
/// keyboard out of a box in the one when a box in the other has it, which no teacher can do.
@Suite(.serialized) @MainActor
struct GraderTests {
  let mac: OneMac
  init() throws { mac = try OneMac() }

  /// Points out of 10. Its first three scores are 8, 10 and 9.
  private static let points = "sci8q12"
  static let rubric = "sci8a3"

  @Test("A1 A11 A12 A16 C14 T1 T5 T7: a score opens it, 1 to 4 pick, → goes on, and it closes on that student's cell")
  func gradesOneAfterAnother() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, Self.rubric)
    let rows = grader.shown.cards.map(\.rowId)
    #expect(grader.focus == .card(rows[0]))
    #expect(page.sheet?.title == "Disease Research Poster")
    try page.press("2", "ArrowDown", "1", "ArrowRight", "3")
    try await until { try await page.saved(1, Self.rubric).levels[rows[1]]?.level == 3 }
    let first = try await page.saved(0, Self.rubric)
    #expect(first.levels[rows[0]]?.level == 2 && first.levels[rows[1]]?.level == 1)
    #expect(try grader.shown.cell == page.at(1, Self.rubric).cell && grader.focus == .card(rows[1]))
    try page.press("Escape")
    try await page.isClosed()
    try await until { page.grid.model.chosen == .score(try page.at(1, Self.rubric)) }
    try await until { page.window.firstResponder === page.grid }
  }

  @Test("C11 C12 L35 L37 T3: scores typed as fast as keys go in each land on the student they were typed for")
  func typesDownTheClass() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let third = try await page.saved(2, Self.points)
    let grader = try await page.open(0, Self.points)
    try page.press("7", "Enter", "4", ".", "5", "Enter")
    try await until { try grader.shown.cell == page.at(2, Self.points).cell }
    try await page.settle()
    #expect(try await page.saved(0, Self.points).points == 7)
    #expect(try await page.saved(1, Self.points).points == 4.5)
    #expect(try await page.saved(2, Self.points).points == third.points)
    // The next score is selected, so what is typed takes its place.
    try page.press("6", "Escape", "Escape")
    try await page.isClosed()
    #expect(try await page.saved(2, Self.points).points == third.points)
  }

  @Test("A keyboard faster than the screen: what is typed after a score is clicked is the Grader's, not the grid's")
  func keepsEarlyKeys() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let at = try page.at(0, Self.points)
    page.grid.grade(try #require(page.grid.shown.place(of: .score(at))))
    for key in ["1", "2"] { try page.page.press(key) }
    try await until { page.grader?.text(in: .score) == "12" }
    page.grader?.close()
    try await page.isClosed()
    #expect(try await page.saved(0, Self.points).points == 12)
    #expect(page.grid.model.box == nil)
  }

  @Test("T2 T4: arrows step until something is typed; Escape puts the saved score back, and a second one closes")
  func leavesAScoreAlone() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, Self.points)
    try page.press("ArrowRight", "3", "ArrowLeft", "2")
    try await until { grader.text(in: .score) == "23" }
    #expect(try grader.shown.cell == page.at(1, Self.points).cell)
    try page.press("Escape")
    try await until { grader.typed == nil }
    #expect(page.sheet != nil && grader.text(in: .score) == "10")
    try page.press("Escape")
    try await page.isClosed()
    #expect(try await page.saved(1, Self.points).points == 10)
  }

  @Test("A14: a box still being typed in is saved as the Grader closes, and before the app quits")
  func savesOnTheWayOut() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    try await page.open(0, Self.points)
    try page.press("5")
    try await until { page.grader?.typed != nil }
    try page.spoken.press(Rules.GraderLabels.done)
    try await page.isClosed()
    #expect(try await page.saved(0, Self.points).points == 5)
    try await page.open(1, Self.points)
    try page.press("6")
    try await until { page.grader?.typed != nil }
    await page.desk.finish()
    #expect(try await page.saved(1, Self.points).points == 6)
  }

  @Test("L39 L40: over twice the total nothing is saved, and who it was for is said, in the Gradebook once it closes")
  func saysWhyNot() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, Self.points)
    try page.press("2", "1", "Enter")
    try await until { try grader.told != nil && grader.shown.cell == page.at(1, Self.points).cell }
    #expect(grader.told?.words.contains("Cece") == true && grader.told?.change == nil)
    let words = try #require(grader.told?.words)
    #expect(page.spoken.words.contains(words))
    try page.press("Escape")
    try await page.isClosed()
    try await until { page.grid.model.said?.words == words && page.grid.model.said?.isRefusal == true }
    #expect(try await page.saved(0, Self.points).points == 8)
  }

  @Test("M1 M3 M4 M7 M8: a status goes on beside a score just typed, greys the grading, and comes off")
  func givesAStatus() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, Self.points)
    try page.press("5")
    try await until { grader.typed != nil }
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

  @Test("M4: Excused on a rubric takes no level from a key or a press, and stepping keeps the card")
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

  @Test("N9 T10: a comment is saved while typing rests; Escape keeps the words and leaves, and a second one closes")
  func savesAComment() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(1, Self.rubric)
    grader.focus = .box(.comment)
    try await page.settle()
    try page.press("H", "i")
    try await until { try await page.saved(1, Self.rubric).comment.hasSuffix("Hi") }
    #expect(grader.focus == .box(.comment) && grader.typed != nil)
    try page.press("!", "Escape")
    try await until { try await page.saved(1, Self.rubric).comment.hasSuffix("Hi!") }
    #expect(grader.focus == .page && page.sheet != nil)
    try page.press("Escape")
    try await page.isClosed()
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

  @Test("T17 N11: Tab goes from a score to the comment, which grows over the page and moves nothing on it")
  func growsTheComment() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, Self.points)
    try page.press("9", "Tab")
    try await until { grader.focus == .box(.comment) }
    try await until { try await page.saved(0, Self.points).points == 9 }
    try await page.settle()
    let (before, height) = (page.spoken.places, page.sheet?.frame.height)
    try page.press("a", "Enter", "b", "Enter", "c", "Enter", "d")
    try await until { try await page.saved(0, Self.points).comment.hasSuffix("a\nb\nc\nd") }
    try await page.settle()
    let after = page.spoken.places
    let name = Rules.GraderLabels.overallComment
    let grown = try #require(after[name]).maxY - (try #require(before[name])).maxY
    #expect(grown > 20 && grown < 72 && page.sheet?.frame.height == height, "\(grown)")
    for name in [Rules.GraderLabels.late, Rules.GraderLabels.done] { #expect(before[name] == after[name], "\(name)") }
  }

  @Test("U6 A17: another device's change waits while a box is typed in, and a student who is gone closes it")
  func waitsForTheTyping() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let (grader, him) = (try await page.open(0, Self.points), try page.at(0, Self.points).cell.studentId.rawValue)
    try page.press("6")
    try await until { grader.typed != nil }
    try await page.run("saveScoreComment('sci8', '\(him)', '\(Self.points)', 'From the iPad')")
    try await page.settle()
    #expect(grader.text(in: .score) == "6" && grader.shown.comment?.text != "From the iPad")
    grader.focus = .page
    try await until { grader.shown.comment?.text == "From the iPad" }
    #expect(grader.shown.score?.text == "6")
    try await page.run("saveStudents('sci8', getStudents('sci8').filter(s => s.id !== '\(him)'))")
    try await page.isClosed()
  }

  @Test("U3 U5: ⌘Z takes back what was done here, for the student it was done to, and nothing from before it opened")
  func undoes() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let was = try await page.saved(0, Self.rubric).levels
    let cell = try page.at(0, "sci8a19").cell
    _ = try await page.desk.door.rules.statusPicked(cell, status: .late)
    let grader = try await page.open(0, Self.rubric)
    #expect(!grader.hasUndo)
    let chosen = try #require(grader.shown.cards.first?.levels.first { $0.isChosen })
    try page.press(String(Int(chosen.key)))
    try await until { grader.told?.words == Rules.GraderLabels.scoreCleared }
    #expect(page.spoken.canPress(Shared.undo))
    try page.press("ArrowRight")
    try await until { try grader.shown.cell == page.at(1, Self.rubric).cell }
    try page.edit("undo")
    try await until { try await page.saved(0, Self.rubric).levels == was }
    try await until { try grader.shown.cell == page.at(0, Self.rubric).cell && !grader.hasUndo }
    try page.edit("redo")
    try await until { try await page.saved(0, Self.rubric).levels != was }
    try page.edit("undo")
    try page.edit("undo")
    try await page.settle()
    #expect(try await page.saved(0, Self.rubric).levels == was)
    #expect(try await page.desk.door.readMark(cell).status == .late)
  }

  @Test("U5: with the Grader open one ⌘Z takes back one change, and the Gradebook under it answers none")
  func undoesOnce() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let before = try page.at(3, Self.points).cell
    _ = try await page.desk.door.rules.scoreLeft(before, text: "1")
    let grader = try await page.open(0, Self.points)
    try await until { page.grid.model.hasUndo }
    for focus in [Grader.Focus.box(.score), .box(.comment), .page] {
      grader.focus = focus
      try await page.settle()
      try page.edit("undo")
      try await page.settle()
      #expect(try await page.desk.door.readMark(before).points == 1, "\(focus)")
    }
    try page.spoken.press(Rules.GraderLabels.late)
    try await until { grader.shown.statuses.contains(where: \.isOn) }
    try page.spoken.press(Rules.GraderLabels.excused)
    try await until { grader.shown.isLocked }
    try page.edit("undo")
    try await page.settle()
    #expect(try await page.saved(0, Self.points).status == .late)
  }
}
