import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Undo and Redo, in a box and out of one.
extension GraderTests {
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

  @Test("U3 U5: ⌘Z at once after a click on a level takes that back, and never a change from before it opened")
  func undoesAtOnce() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let before = try page.at(0, "sci8a19").cell
    _ = try await page.desk.door.rules.statusPicked(before, status: .late)
    let was = try await page.saved(0, Self.rubric).levels
    let grader = try await page.open(0, Self.rubric)
    let chosen = try #require(grader.shown.cards.first?.levels.first { $0.isChosen })
    let engine = page.desk.door.engine.queue
    do {
      // The click is not answered until after ⌘Z.
      engine.suspend()
      defer { engine.resume() }
      try page.click(chosen.spoken)
      try await until { try page.edit("undo") }
    }
    try await page.settle()
    #expect(try await page.saved(0, Self.rubric).levels == was)
    try page.edit("redo")
    try await until { try await page.saved(0, Self.rubric).levels != was }
    #expect(try await page.desk.door.readMark(before).status == .late)
  }

  @Test("U3 U5: ⌘Z straight after a level's key takes that level back, not the change before it")
  func undoesAfterItsKeys() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, Self.rubric)
    let levels = try #require(grader.shown.cards.first).levels
    let chosen = String(Int(try #require(levels.first { $0.isChosen }).key))
    try page.press(String(Int(try #require(levels.first { !$0.isChosen }).key)))
    try await until { grader.hasUndo }
    let first = try await page.saved(0, Self.rubric).levels
    try page.press(chosen)
    try page.pressUndo()
    try await page.settle()
    #expect(try await page.saved(0, Self.rubric).levels == first)
    try page.edit("redo")
    try await until { try await page.saved(0, Self.rubric).levels != first }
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
    try await until {
      grader.shown.statuses.contains(where: \.isOn) && page.spoken.canPress(Rules.GraderLabels.excused)
    }
    try page.spoken.press(Rules.GraderLabels.excused)
    try await until { grader.shown.isLocked }
    try page.edit("undo")
    try await page.settle()
    #expect(try await page.saved(0, Self.points).status == .late)
  }

  @Test("U4: ⌘Z in a box puts the saved words back, and what is on screen is what is saved")
  func undoesInABox() async throws {
    // Another window of the app's, with a box of its own in a sheet: ⌘Z here is not for that one.
    let (other, sheet, box) = (NSWindow(), NSWindow(), NSTextView())
    sheet.contentView = box
    other.beginSheet(sheet) { _ in }
    sheet.makeFirstResponder(box)
    defer { other.endSheet(sheet) }
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, Self.points)
    try page.press("5")
    try await until { grader.typed?.text == "5" }
    try await page.settle()
    try page.edit("undo")
    try await page.settle()
    try await until { grader.text(in: .score) == "8" }
    try page.press("Tab")
    try await until { grader.focus == .box(.comment) }
    await grader.finish()
    #expect(try await page.saved(0, Self.points).points == 8)
  }

  @Test("U5: ⌘Z and ⌘⇧Z go back no further than the Grader's opening, after a comment that was begun before it")
  func stopsAtItsOpening() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let (rules, door) = (page.desk.door.rules, page.desk.door)
    let (cell, other) = (try page.at(0, Self.points).cell, try page.at(4, Self.points).cell)
    let was = try await door.readMark(other)
    _ = try await rules.scoreLeft(other, text: "1")
    _ = try await door.undoLast(cell.classId)
    var grader = try await page.open(0, Self.points)
    try page.edit("redo")
    try await page.settle()
    #expect(try await door.readMark(other) == was && grader.shown.cell == cell)
    grader.close()
    try await page.isClosed()
    _ = try await rules.scoreLeft(other, text: "2")
    _ = try await rules.commentLeft(cell, text: "Before")
    grader = try await page.open(0, Self.points)
    try page.press("Tab", "!")
    try await until { try await door.readMark(cell).comment == "Before!" }
    try page.press("Escape")
    try await until { grader.typed == nil }
    for _ in 0..<3 {
      try page.edit("undo")
      try await page.settle()
    }
    #expect(try await door.readMark(cell).comment == "Before")
    #expect(try await door.readMark(other).points == 2 && grader.shown.cell == cell)
  }

  @Test("U4: ⌘Z in the Gradebook's Search is heard too")
  func undoesASearch() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    try await page.page.goToSearch()
    for letter in ["C", "e", "c", "e"] { try page.page.press(letter) }
    try await until { page.grid.shown.sheet.rows.count == 1 }
    try #require(page.window.firstResponder as? NSTextView).undoManager?.undo()
    try await until { page.grid.model.search.isEmpty && page.grid.shown.sheet.rows.count == 27 }
  }

  @Test("U3: undoing a change to other work leaves the Grader on its student")
  func staysAfterOtherWork() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let (door, other) = (page.desk.door, try page.at(4, Self.rubric).cell)
    let grader = try await page.open(0, Self.points)
    let cell = grader.shown.cell
    _ = try await door.rules.statusPicked(other, status: .late)
    let change = try #require(try await door.lastChange(cell.classId))
    grader.takeBack(change)
    await grader.finish()
    #expect(try await door.readMark(other).status == nil)
    #expect(grader.shown.cell == cell)
  }
}
