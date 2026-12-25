import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Undo in the Mac's Gradebook, line by line (docs/plans/gradebook-parity.md, section J).
@MainActor
struct GradebookUndoProofTests {
  let mac: OneMac
  init() throws { mac = try OneMac() }

  private func place(_ row: Int, _ column: Int) -> Rules.Place {
    Rules.Place(row: Double(row), column: Double(column))
  }

  // J1 J3: ⌘Z takes back a score, a clear and a bulk mark, newest first, up to 50. One whose cell has changed since is
  // left alone.
  @Test func undoTakesBackScoresClearsAndBulkMarks() async throws {
    let page = try await GridInWindow(mac)
    let (points, quiz) = (try page.column("sci8q12"), try page.column("sci8-quiz-growth-explain"))
    let blanks = page.sheet.rows.count { $0.marks[quiz].shown.kind == .none }
    try await page.choose(0, points)
    try await page.press("9", "Enter", "Escape")
    page.grid.menus.cellChose(.clear, try page.score(place(1, points)))
    try await page.settle()
    page.grid.menus.titleChose(.missing, try page.work(quiz))
    try await until { page.model.told?.words.hasSuffix("marked Missing") == true }
    try await page.settle()
    #expect(page.sheet.rows.allSatisfy { $0.marks[quiz].shown.kind != .none })
    try await page.menuUndo()
    #expect(page.sheet.rows.count { $0.marks[quiz].shown.kind == .none } == blanks)
    #expect(try await page.saved(1, points).points == nil)
    try await page.menuUndo()
    #expect(try await page.saved(1, points).points == 10 && page.model.place == place(1, points))
    #expect(try await page.saved(0, points).points == 9)
    try await page.menuUndo()
    #expect(try await page.saved(0, points).points == 8 && page.model.place == place(0, points))
    let undo = NSMenuItem(title: "", action: #selector(GridScroll.undo(_:)), keyEquivalent: "")
    #expect(!page.model.hasUndo && !page.grid.validateUserInterfaceItem(undo))
    // Changed since, somewhere else.
    try await page.press("7", "Enter", "Escape")
    try await page.run("setPointsScore('sci8', 'st1', 'sci8q12', 3)")
    try await page.menuUndo()
    #expect(try await page.saved(0, points).points == 3 && page.mark(0, points).shown.text == "3")
    // The last 50, and no more.
    let cell = page.page.cell(2, points)
    for score in 1...51 { _ = try await page.desk.door.typePoints(cell, points: Double(score) / 5) }
    for _ in 1...50 { #expect(try await page.desk.door.undoLast(page.page.classId) != nil) }
    #expect(try await page.desk.door.undoLast(page.page.classId) == nil)
    #expect(try await page.saved(2, points).points == 0.2)
  }

  // J1: ⌘Z puts back an assessment deleted from its title, with its scores.
  @Test func undoPutsBackADeletedAssessment() async throws {
    let page = try await GridInWindow(mac)
    let points = try page.column("sci8q12")
    let scores = page.sheet.rows.map { $0.marks[points].shown.text }
    page.grid.menus.titleChose(.delete, try page.work(points))
    try await until { page.model.asked != nil }
    await page.model.asked?.yes()
    try await page.settle()
    #expect(!page.sheet.pieces.contains { $0.assessment.id.rawValue == "sci8q12" })
    try await page.menuUndo()
    try await until {
      try await page.settle()
      return page.sheet.pieces.contains { $0.assessment.id.rawValue == "sci8q12" }
    }
    let back = try page.column("sci8q12")
    #expect(page.sheet.rows.map { $0.marks[back].shown.text } == scores)
  }

  // K2: Escape lets a chosen score go, and Return or Space opens the Grader on it.
  @Test(arguments: ["Enter", " "]) func theGraderOpensFromTheKeyboard(_ key: String) async throws {
    let page = try await GridInWindow(mac)
    let points = try page.column("sci8q12")
    try await page.choose(1, points)
    try await page.press("Escape")
    #expect(page.model.place == nil && page.model.grading == nil)
    try await page.choose(1, points)
    try await page.press(key)
    try await until { page.model.grading != nil }
    #expect(try page.model.grading?.shown.cell == page.score(place(1, points)).cell)
  }

  // J1: pressed with no wait after a mark, ⌘Z takes back that one and leaves the one before it.
  // The second student has a 2 already, so a 2 there would be no change to take back.
  @Test(arguments: [["1"], ["1", "3"]]) func undoAtOnceTakesBackTheLastMark(_ keys: [String]) async throws {
    let page = try await GridInWindow(mac, .competencies)
    let quiz = try page.column("sci8-quiz-growth-explain")
    let was = (try await page.saved(0, quiz), try await page.saved(1, quiz))
    try await page.choose(0, quiz)
    try await page.press("1")
    let one = try await page.saved(0, quiz)
    try await page.menuUndo()
    #expect(one != was.0 && !page.model.hasUndo)
    try await page.choose(0, quiz)
    try await page.pressThenUndo(keys)
    #expect(try await page.saved(0, quiz) == (keys.count == 1 ? was.0 : one))
    #expect(try await page.saved(1, quiz) == was.1)
  }

  // J2: it still works after leaving the page and coming back. J4: it never takes back another class's change.
  @Test func undoIsKeptForItsOwnClass() async throws {
    let page = try await GridInWindow(mac)
    let points = try page.column("sci8q12")
    try await page.choose(0, points)
    try await page.press("9", "Enter", "Escape")
    let desk = page.desk
    let other = try #require(try await desk.door.engine.value(String.self, "createCourse({ name: 'Other' }).id"))
    await desk.openClass(Door.ClassId(rawValue: other))
    let there = GradebookModel(desk)
    there.room = 1200
    await there.read()
    #expect(desk.classId?.rawValue == other && !there.hasUndo)
    there.undo()
    await withCheckedContinuation { done in there.inTurn { done.resume() } }
    #expect(try await page.saved(0, points).points == 9)
    await desk.openClass(page.page.classId)
    let back = GradebookModel(desk)
    back.room = 1200
    await back.read()
    #expect(back.hasUndo)
    back.undo()
    try await until { try await page.saved(0, points).points == 8 }
    #expect(back.place == place(0, points))
  }

  // J5: comments and rubric ticks come back with the score, and no score goes under Missing.
  @Test func undoPutsBackCommentsAndTicksButNothingUnderMissing() async throws {
    let page = try await GridInWindow(mac)
    let ticked = try #require(
      try await page.desk.door.engine.value(
        [String].self,
        """
        Object.entries(getRubricChecks('sci8')).filter(([key, ticks]) => ticks.length > 1 && key.startsWith('st'))
          .map(([key]) => key).find(key => getScores('sci8')[key.split(':')[0]]
            .some(e => e.assessmentId === key.split(':')[1] && e.score > 0)).split(':')
        """))
    let (student, work) = (ticked[0], ticked[1])
    try await page.run("saveScoreComment('sci8', '\(student)', '\(work)', 'Well argued')")
    let row = try #require(page.sheet.rows.firstIndex { $0.student.id.rawValue == student })
    let column = try page.column(work)
    let was = try await page.saved(row, column)
    let read = "[...getRubricCheckIds('sci8', '\(student)', '\(work)')].sort()"
    let ticks = try await page.desk.door.engine.value([String].self, read)
    #expect(was.comment == "Well argued" && !was.levels.isEmpty && ticks?.isEmpty == false)
    page.model.choose(place(row, column))
    page.grid.menus.cellChose(.clear, try page.score(place(row, column)))
    try await page.settle()
    #expect(try await page.saved(row, column).levels.isEmpty)
    #expect(try await page.desk.door.engine.value([String].self, read)?.isEmpty == true)
    try await page.menuUndo()
    #expect(try await page.saved(row, column) == was)
    #expect(try await page.desk.door.engine.value([String].self, read) == ticks)
    // Cleared, then marked Missing: the score stays off.
    page.grid.menus.cellChose(.clear, try page.score(place(row, column)))
    page.grid.menus.cellChose(.missing, try page.score(place(row, column)))
    try await page.settle()
    try await page.menuUndo()
    let left = try await page.saved(row, column)
    #expect(left.levels.isEmpty && left.status == .missing && page.mark(row, column).shown.text == "M")
  }

  // J7: while the box is open ⌘Z and ⌘⇧Z are the box's own, and the class's scores stay.
  @Test func undoInTheBoxIsTheBoxsOwn() async throws {
    let page = try await GridInWindow(mac)
    let points = try page.column("sci8q12")
    try await page.choose(0, points)
    try await page.press("9", "Enter")
    // The box is on the next score, which is selected: 1 is typed over it.
    #expect(page.grid.field?.text.stringValue == "10")
    try await page.press("1")
    #expect(page.grid.field?.text.stringValue == "1")
    try await page.menuUndo()
    #expect(page.grid.field?.text.stringValue == "10")
    let redo = NSMenuItem(title: "Redo", action: #selector(GridScroll.redo(_:)), keyEquivalent: "")
    #expect(page.grid.validateUserInterfaceItem(redo))
    try await page.menuRedo()
    #expect(page.grid.field?.text.stringValue == "1")
    #expect(!page.grid.validateUserInterfaceItem(redo))
    #expect(try await page.saved(0, points).points == 9)
    try await page.press("Escape")
    try await page.menuUndo()
    #expect(try await page.saved(0, points).points == 8)
  }

  // J8: ⌘⇧Z puts back what ⌘Z took, one at a time, and shows where, until something new is typed. Never over newer work.
  @Test func redoPutsBackWhatUndoTook() async throws {
    let page = try await GridInWindow(mac)
    let points = try page.column("sci8q12")
    func score() async throws -> Double? { try await page.saved(0, points).points }
    try await page.choose(0, points)
    try await page.press("9", "Enter", "Escape")
    page.grid.menus.cellChose(.clear, try page.score(place(0, points)))
    try await page.settle()
    try await page.menuUndo()
    try await page.menuUndo()
    #expect(try await score() == 8)
    try await page.choose(2, points)
    try await page.menuRedo()
    #expect(try await score() == 9 && page.mark(0, points).shown.text == "9" && page.model.place == place(0, points))
    try await page.menuRedo()
    #expect(try await score() == nil)
    // Nothing is left to do again.
    try await page.menuRedo()
    #expect(try await score() == nil)
    // Something new is typed.
    try await page.menuUndo()
    try await page.choose(1, points)
    try await page.press("7", "Enter", "Escape")
    try await page.menuRedo()
    #expect(try await score() == 9)
    #expect(try await page.saved(1, points).points == 7)
    // The same score has changed since, somewhere else.
    try await page.menuUndo()
    try await page.run("setPointsScore('sci8', '\(page.sheet.rows[1].student.id.rawValue)', 'sci8q12', 3)")
    try await page.menuRedo()
    #expect(try await page.saved(1, points).points == 3)
  }
}
