import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Typing a score, the rules every score keeps, and undo in the Mac's Gradebook, line by line
/// (docs/plans/gradebook-parity.md, E13, E14 and sections I and J).
@MainActor
struct GradebookEntryProofTests {
  let mac: OneMac
  init() throws { mac = try OneMac() }

  private func place(_ row: Int, _ column: Int) -> Rules.Place {
    Rules.Place(row: Double(row), column: Double(column))
  }

  // E13: Return saves and moves down, Tab right, Shift+Tab left, Escape cancels, clicking away saves.
  @Test func theBoxSavesAndMovesAsItsKeysSay() async throws {
    let page = try await GridInWindow(mac)
    let column = try page.column("sci8q12")
    try await page.click(0, column)
    try await page.press("9", "Enter")
    #expect(try await page.saved(0, column).points == 9)
    #expect(page.mark(0, column).shown.text == "9")
    #expect(page.model.boxPlace == place(1, column) && page.model.box?.box.selects == true)
    // Typing over the score, which is selected.
    try await page.press("5", "Tab")
    #expect(try await page.saved(1, column).points == 5)
    #expect(page.model.place == place(1, column + 1))
    page.model.box = nil
    try await page.click(1, column)
    try await page.press("6")
    try await page.press("Tab", shift: true)
    #expect(try await page.saved(1, column).points == 6)
    #expect(page.model.place == place(1, column - 1))
    page.model.box = nil
    try await page.click(1, column)
    try await page.press("2", "Escape")
    #expect(try await page.saved(1, column).points == 6)
    #expect(page.model.box == nil && page.model.place == place(1, column))
    try await page.press("7")
    try await page.click(4, column)
    #expect(try await page.saved(1, column).points == 7)
    #expect(page.model.box == nil && page.model.place == place(4, column))
  }

  // E14: one level goes to every competency of the work, even the one its box held. A box nobody typed in writes nothing.
  @Test func aLevelGoesToEveryCompetency() async throws {
    let page = try await GridInWindow(mac)
    let column = try page.column("sci8-quiz-growth-explain")
    let rows = page.sheet.pieces[column].assessment.rows.map(\.id)
    #expect(rows.count == 3)
    let next = try await page.saved(1, column)
    #expect(Set(next.levels.values.map(\.level)).count > 1)
    try await page.click(0, column)
    try await page.press("2", "Enter")
    let saved = try await page.saved(0, column)
    #expect(rows.allSatisfy { saved.levels[$0] == Door.Level(level: 2, plusMinus: 0) })
    #expect(page.mark(0, column).shown.text == "2.0")
    // Now the box is on the next student, whose levels differ. Return leaves them as they are.
    let change = try await page.desk.door.lastChange(page.page.classId)
    #expect(page.model.boxPlace == place(1, column))
    let held = try #require(page.model.box?.box.text)
    try await page.press("Enter")
    #expect(page.model.place == place(2, column))
    #expect(try await page.saved(1, column) == next)
    #expect(try await page.desk.door.lastChange(page.page.classId) == change)
    // The level it held, typed over it, goes to all of them.
    try await page.press("Escape")
    try await page.click(1, column)
    try await page.press(held, "Enter")
    let typed = try await page.saved(1, column)
    #expect(rows.allSatisfy { typed.levels[$0].map { "\($0.level) \($0.plusMinus)" } == "\(held) 0" })
  }

  // I1: a typo leaves the score, and only an empty box clears it.
  @Test func aTypoLeavesTheScore() async throws {
    let page = try await GridInWindow(mac)
    let (points, levels) = (try page.column("sci8q12"), try page.column("sci8-quiz-growth-explain"))
    for typo in [["9", "-"], ["-"], ["."], ["1", "e"]] {
      try await page.click(0, points)
      page.model.choose(.edit, at: place(0, points))
      try await page.settle()
      for key in typo { try await page.press(key) }
      #expect(page.grid.field?.text.stringValue == typo.joined())
      try await page.press("Enter", "Escape")
      #expect(try await page.saved(0, points).points == 8)
    }
    let was = try await page.saved(0, levels)
    for typo in ["5", "0", "."] {
      try await page.click(0, levels)
      page.model.choose(.edit, at: place(0, levels))
      try await page.settle()
      try await page.press(typo, "Enter", "Escape")
      #expect(try await page.saved(0, levels) == was)
    }
    for column in [points, levels] {
      try await page.click(0, column)
      page.model.choose(.edit, at: place(0, column))
      try await page.settle()
      try await page.press("Backspace", "Enter", "Escape")
      #expect(page.mark(0, column).shown.kind == .none)
    }
    #expect(try await page.saved(0, points).points == nil)
    #expect(try await page.saved(0, levels).levels.isEmpty)
  }

  // I2 I3 I5: below 0 and past twice the total are refused, and twice the total is extra credit. The total is the
  // student's own, where a question was dropped for them.
  @Test func pointsStopAtTwiceTheStudentsOwnTotal() async throws {
    let page = try await GridInWindow(mac)
    let column = try page.column("sci8q12")
    func type(_ typed: String) async throws -> String? {
      try await page.click(0, column)
      page.model.said = nil
      page.model.choose(.edit, at: place(0, column))
      try await page.settle()
      for key in typed { try await page.press(String(key)) }
      try await page.press("Enter")
      let said = page.model.said
      #expect(said == nil || (said?.isRefusal == true && page.grid.bubble?.said == said))
      try await page.press("Escape")
      return said?.words
    }
    let name = page.sheet.rows[0].student.name
    #expect(try await type("-1") == "\(name): -1 was not saved. A score can’t be below 0.")
    #expect(
      try await type("20.5")
        == "\(name): 20.5 was not saved. This is out of 10, and extra credit stops at 20.")
    #expect(try await page.saved(0, column).points == 8)
    #expect(try await type("20") == nil)
    #expect(try await page.saved(0, column).points == 20 && page.mark(0, column).shown.text == "20")
    #expect(!page.mark(0, column).shown.outOfRange)
    try await page.run("setPointsScore('sci8', 'st1', 'sci8q12', 8, 9)")
    #expect(page.mark(0, column).shown.outOf == 9)
    #expect(page.sheet.rows[0].scores[column].spoken.contains("8 out of 9"))
    #expect(try await type("19") == "\(name): 19 was not saved. This is out of 9, and extra credit stops at 18.")
    #expect(try await page.saved(0, column).points == 8)
    #expect(try await type("18") == nil)
    #expect(try await page.saved(0, column).points == 18 && page.mark(0, column).shown.outOf == 9)
  }

  // I4: work marked Missing or Excused takes no score, from any key, the menu or the box, in either view.
  @Test func missingAndExcusedWorkTakesNoScore() async throws {
    let page = try await GridInWindow(mac)
    let ids = ["sci8q12", "sci8-quiz-growth-explain", "sci8q4", "sci8a1"]
    var had: [String: Door.Mark] = [:]
    for (id, status) in zip(ids, [Rules.CellAction.missing, .excused, .missing, .excused]) {
      page.grid.menus.cellChose(status, try page.score(place(0, try page.column(id))))
      try await page.settle()
      had[id] = try await page.saved(0, try page.column(id))
      #expect(had[id]?.locked == true)
    }
    for view in [Rules.View.scores, .competencies] {
      page.model.view = view
      try await page.settle()
      for id in ids {
        let first = try page.column(id)
        for key in ["1", "3", "5", "0", "+", "-", "c", "x", "Backspace", "Delete"] {
          page.model.choose(place(0, first))
          try await page.press(key)
          #expect(page.model.box == nil)
        }
        #expect(try await page.saved(0, first) == had[id])
      }
      page.model.choose(place(0, try page.column("sci8q12")))
      try await page.press("3")
      #expect(page.model.said?.words.hasPrefix("Marked Missing. Take it off in") == true)
    }
    page.model.view = .scores
    try await page.settle()
    let points = try page.column("sci8q12")
    try await page.click(0, points)
    page.model.choose(.edit, at: place(0, points))
    try await page.settle()
    #expect(page.model.box == nil && page.model.said?.words.hasPrefix("Marked Missing.") == true)
    // Marked while the box was open: the box does not save.
    try await page.click(1, points)
    try await page.press("4")
    try await page.run("setAssignmentStatus('sci8', 'st2', 'sci8q12', 'NS')")
    let was = try await page.saved(1, points).points
    try await page.press("Enter")
    #expect(try await page.saved(1, points).points == was)
    #expect(page.model.said?.words.hasSuffix("Not saved. Take off Missing or Excused to change this score.") == true)
  }

  // A teacher has ten seconds to press Undo on the message (ui/UndoMessage.tsx) and six to read why a score was not saved
  // (web/useTip.ts). The tests give themselves longer.
  @Test func theMessagesStayAsLongAsOnTheWeb() throws {
    let model = GradebookModel(try mac.desk())
    #expect(model.tellsFor == .seconds(10) && model.saysFor == .seconds(6))
  }

  // I6: a bulk mark passes by a cell with a score, and one with only a comment.
  @Test func bulkMarksLeaveScoresAndComments() async throws {
    let page = try await GridInWindow(mac)
    let column = try page.column("sci8-quiz-growth-explain")
    let blank = page.sheet.rows.indices.filter { page.mark($0, column).shown.kind == .none }
    #expect(blank.count > 2)
    let told = page.sheet.rows[blank[0]].student.id.rawValue
    try await page.run("saveScoreComment('sci8', '\(told)', 'sci8-quiz-growth-explain', 'See me')")
    let was = page.sheet.rows.map { $0.marks[column].shown }
    page.grid.menus.titleChose(.excused, try page.work(column))
    try await until { page.model.told != nil }
    try await page.settle()
    #expect(page.model.told?.words == "\(blank.count - 1) blank cells marked Excused")
    for row in page.sheet.rows.indices {
      let isMarked = blank.dropFirst().contains(row)
      #expect(isMarked ? page.mark(row, column).shown.text == "EXC" : page.mark(row, column).shown == was[row])
    }
    #expect(try await page.saved(blank[0], column).comment == "See me")
    #expect(try await page.saved(blank[0], column).status == nil)
  }

  // I7: work with no date is scored on the class's own today.
  @Test func undatedWorkIsScoredOnTheClassesToday() async throws {
    let page = try await GridInWindow(
      mac,
      setUp: """
        saveAssessments('sci8', getAssessments('sci8').map(a =>
          a.id === 'sci8-quiz-growth-explain' ? { ...a, date: '' } : a))
        """)
    let column = try page.column("sci8-quiz-growth-explain")
    try await page.click(0, column)
    try await page.press("3", "Enter")
    let days = try await page.desk.door.engine.value(
      [String].self, "getScores('sci8').st1.filter(e => e.assessmentId === 'sci8-quiz-growth-explain').map(e => e.date)"
    )
    let today = try #require(try await page.desk.door.engine.value(String.self, "courseToday('sci8')"))
    #expect(days == [today, today, today])
  }

  // I8: a save that fails shows on the sync dot and nowhere else, and the score stays.
  @Test func aSaveThatFailsShowsOnlyOnTheDot() async throws {
    _ = try await mac.signedIn()
    let page = try await GridInWindow(mac)
    mac.server.refuse("upsert_tag_score", 403, #"{"code":"42501","message":"permission denied"}"#)
    let column = try page.page.column(.levels)
    let level = page.mark(0, column).shown.level == 2 ? "3" : "2"
    try await page.click(0, column)
    try await page.press(level, "Enter", "Escape")
    try await until { page.desk.saving?.state == .problem }
    try await page.settle()
    #expect(mac.server.count("upsert_tag_score") > 0)
    #expect(page.model.said == nil && page.model.told == nil && page.model.asked == nil && page.grid.bubble == nil)
    #expect(page.mark(0, column).shown.level == Double(level))
  }

  // I9: changing a returned grade makes it a draft again, and a pair's grades go back together.
  @Test func aReturnedGradeChangedIsADraftAgain() async throws {
    let page = try await GridInWindow(mac)
    let (lab, aiden, olivia) = (try page.column("sci8a21"), try page.row("Aiden"), try page.row("Olivia"))
    let work = page.sheet.pieces[lab].assessment
    for row in work.rows {
      let level = Door.Level(level: 3, plusMinus: 0)
      #expect(try await page.desk.door.setLevel(page.page.cell(aiden, lab), rowId: row.id, level: level).saved)
    }
    try await page.settle()
    #expect(page.mark(aiden, lab).waiting.draft && page.mark(olivia, lab).waiting.draft)
    // Only Aiden is on screen, and Olivia's comes with it.
    page.model.search = "aiden"
    try await page.settle()
    #expect(page.sheet.rows.count == 1)
    page.grid.menus.titleChose(.return, try page.work(lab))
    try await until {
      try await page.desk.door.readReturned(
        page.page.classId, assessmentId: work.id,
        studentIds: [page.sheet.rows[0].student.id]
      ).students.count == 1
    }
    page.model.search = ""
    try await page.settle()
    #expect(!page.mark(aiden, lab).waiting.draft && !page.mark(olivia, lab).waiting.draft)
    page.model.view = .competencies
    try await page.settle()
    let column = try page.column("sci8a21")
    let new = page.sheet.rows[aiden].scores[column].level?.level == 2 ? "3" : "2"
    page.model.choose(place(aiden, column))
    try await page.press(new)
    #expect(page.sheet.rows[aiden].scores[column].level?.text == new)
    #expect(page.mark(aiden, column).waiting.draft && page.mark(olivia, column).waiting.draft)
  }
}
