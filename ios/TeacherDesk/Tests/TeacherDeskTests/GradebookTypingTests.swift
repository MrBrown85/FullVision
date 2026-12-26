import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Typing and undo in the Mac's Gradebook: what a key does is the page rules' to say and to save, and the screen
/// carries it.
@MainActor @Suite(.inTime)
struct GradebookTypingTests {
  let mac: OneMac

  init() throws { mac = try OneMac() }

  private func opened(_ view: Rules.View = .scores) async throws -> GradebookOpened {
    try await .open(mac, view)
  }

  private func key(_ typed: String, code: UInt16 = 0, flags: NSEvent.ModifierFlags = []) throws -> NSEvent {
    try #require(
      NSEvent.keyEvent(
        with: .keyDown, location: .zero, modifierFlags: flags, timestamp: 0, windowNumber: 0, context: nil,
        characters: typed, charactersIgnoringModifiers: typed, isARepeat: false, keyCode: code))
  }

  @Test func typesAScoreInTheBoxAndGoesOnToTheNextStudent() async throws {
    let page = try await opened()
    let model = page.model
    let column = try page.column(.levels)
    let at = Rules.Place(row: 0, column: Double(column))
    model.choose(at)
    // A digit opens the box holding it. Return saves and opens the next student's, on their score (E13).
    model.type("3")
    try await until { model.box != nil }
    model.endBox("3", isTyped: true, key: "Enter", shift: false)
    let below = Rules.Place(row: 1, column: Double(column))
    try await until { model.boxPlace == below }
    #expect(try await page.score(0, column).level == 3)
    // Escape leaves the score as it was.
    let was = try await page.score(1, column)
    model.endBox("1", isTyped: true, key: "Escape", shift: false)
    try await until { model.box == nil }
    #expect(try await page.score(1, column) == was)
  }

  @Test func saysWhyPointsWereNotSavedByName() async throws {
    let page = try await opened()
    let model = page.model
    let column = try page.column(.points)
    let was = try await page.score(0, column)
    model.choose(Rules.Place(row: 0, column: Double(column)))
    model.type("9")
    try await until { model.box != nil }
    #expect(model.box?.box.scoring == .points)
    model.endBox("99999", isTyped: true, key: "Enter", shift: false)
    try await until { model.said != nil }
    // I4: said by name, since Return has gone on to the next student.
    let name = page.shown.sheet.rows[0].student.name
    #expect(model.said?.isRefusal == true)
    #expect(model.said?.words.hasPrefix("\(name): 99999 was not saved.") == true)
    #expect(try await page.score(0, column) == was)
  }

  /// A save that fails is not a box that closed: what was typed is still in it, and Return saves it once it can be.
  @Test func aScoreThatCannotBeSavedStaysInItsBox() async throws {
    let page = try await opened()
    let model = page.model
    let column = try page.column(.points)
    let (at, was) = (Rules.Place(row: 0, column: Double(column)), try await page.score(0, column))
    model.choose(at)
    model.type("9")
    try await until { model.box != nil }
    let engine = page.desk.door.engine
    _ = try await engine.call("(globalThis.kept = FullVisionRules.boxDone, FullVisionRules.boxDone = () => null.x, 0)")
    for failures in 1...2 {
      model.endBox("9", isTyped: true, key: "Enter", shift: false)
      try await until { model.box?.failures == failures }
      #expect(model.box?.unsaved == "9" && model.boxPlace == at)
      #expect(model.said?.words == "Not saved." && model.saidPlace == at)
    }
    let field = ScoreField(try #require(model.box), over: .zero, percentOf: { _ in nil }, onEnd: { _, _, _ in })
    #expect(field.text.stringValue == "9")
    #expect(try await page.score(0, column) == was)
    _ = try await engine.call("(FullVisionRules.boxDone = kept, 0)")
    model.endBox("9", isTyped: true, key: "Enter", shift: false)
    try await until { try await page.score(0, column) != was }
    // The next box opens once the score is in.
    try await until { model.boxPlace == Rules.Place(row: 1, column: Double(column)) }
  }

  @Test func savesALevelAtOnceInCompetenciesAndTakesChangesBack() async throws {
    let page = try await opened(.competencies)
    let model = page.model
    let column = try page.column(.levels, onRubric: true)
    let at = Rules.Place(row: 0, column: Double(column))
    func level() async throws -> String? {
      await model.read()
      return page.shown.sheet.rows[0].scores[column].level?.text
    }
    // H9: a level saves at once and goes down.
    model.choose(at)
    model.type("3")
    let below = Rules.Place(row: 1, column: Double(column))
    try await until { model.place == below }
    #expect(try await level() == "3")
    // H10: + raises the same level.
    model.choose(at)
    model.type("+")
    try await until { try await level() == "3+" }
    // H13: clearing can be undone, which puts the score back.
    model.type("Backspace")
    try await until { model.told != nil }
    #expect(try await level() != "3+")
    model.choose(below)
    try await until { model.place == below }
    model.takeBack()
    try await until { model.place == at }
    #expect(try await level() == "3+")
    // J6: ⌘Z takes back the last change, which was the +.
    model.choose(below)
    try await until { model.place == below }
    model.undo()
    try await until { model.place == at }
    #expect(try await level() == "3")
  }

  @Test func typesDownAColumnAsFastAsTheKeysCome() async throws {
    let page = try await opened()
    let model = page.model
    let column = try page.column(.levels)
    let grid = GridScroll(page.shown, page.model, corner: NSView())
    grid.frame = NSRect(x: 0, y: 0, width: 1200, height: 700)
    grid.choose(Rules.Place(row: 0, column: Double(column)))
    // Every key at once: none waits for the page to answer the one before. 3 ⏎ 4 ⏎ 2 ⏎.
    for typed in ["3", "4", "2"] {
      grid.keyDown(with: try key(typed))
      grid.keyDown(with: try key("\r", code: 36))
    }
    try await until { model.boxPlace == Rules.Place(row: 3, column: Double(column)) && grid.waiting.isEmpty }
    #expect(try await page.score(0, column).level == 3)
    #expect(try await page.score(1, column).level == 4)
    #expect(try await page.score(2, column).level == 2)
  }

  @Test func theBoxTakesWhatANumberBoxTakes() async throws {
    let page = try await opened(.competencies)
    let model = page.model
    let column = try page.column(.points)
    let at = Rules.Place(row: 0, column: Double(column))
    model.choose(at)
    // H11: a digit on points opens the box.
    model.type("5")
    try await until { model.box != nil }
    let open = try #require(model.box)
    var ended: [String] = []
    let field = ScoreField(open, over: NSRect(x: 0, y: 0, width: 60, height: 48), percentOf: model.percent) {
      ended.append("\($0) \($1) \($2.name)")
    }
    field.take(GridKey(name: "."))
    field.take(GridKey(name: "5"))
    field.take(GridKey(name: "x"))
    #expect(field.text.stringValue == "5.5")
    field.take(GridKey(name: "Backspace"))
    field.take(GridKey(name: "Tab", shift: true))
    field.take(GridKey(name: "Enter"))
    #expect(ended == ["5. true Tab"])
  }
}
