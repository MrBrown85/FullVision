import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Opening the Gradebook, and its toolbar, on the Mac: lines A and B of docs/plans/gradebook-parity.md.
@MainActor @Suite(.inTime)
struct GradebookFrameProofTests {
  let mac: OneMac

  init() throws { mac = try OneMac() }

  private func demo() async throws -> GradebookWindow {
    let desk = try mac.desk()
    await desk.open()
    await desk.startDemo()
    return try await GradebookWindow(desk)
  }

  // A6: a score still in its box is saved when the page is left, the class changes, or what is shown changes.
  // The last two leave the page with a box that never had the keyboard.
  @Test(arguments: [
    "page", "class", "search", "show", "view", "page, without the keyboard", "page, another window typing",
  ])
  func savesAScoreStillBeingTyped(when changed: String) async throws {
    let one = try OneClassChanged()
    if changed == "class" { one.serve(mac, others: [one.another(2, "Another Class")]) }
    let page = changed == "class" ? try await GradebookWindow(try await mac.signedIn()) : try await demo()
    defer { page.close() }
    let (desk, classId) = (page.desk, try #require(page.desk.classId))
    try await until { page.sheet?.rows.isEmpty == false }
    let (grid, sheet) = (try #require(page.grid), try #require(page.sheet))
    let column = try #require(
      sheet.pieces.firstIndex { $0.assessment.scoring == .levels && !$0.assessment.onRubric })
    let (student, work) = (sheet.rows[0].student.id, sheet.pieces[column].assessment.id)
    func level() async throws -> Double {
      try await desk.door.readCellShown(classId, studentId: student, assessmentId: work).level
    }
    #expect(try await level() != 1)
    let keeper = try await keepsTheKeyboard(when: changed, from: grid.window)
    defer { if let other = keeper as? NSWindow { TypingTurn.end(other) } }
    grid.choose(Rules.Place(row: 0, column: Double(column)))
    grid.send(GridKey(name: "1"))
    try await until { grid.field?.text.stringValue == "1" }
    #expect(keeper == nil || grid.field?.text.currentEditor() == nil)
    switch changed {
    case "page", "page, without the keyboard", "page, another window typing": desk.place = .page(.dashboard)
    case "class": await desk.openClass(try #require(desk.classes.map(\.id).first { $0 != classId }))
    case "search": try await page.write("a")
    case "show": try page.show(only: "To Return")
    default: page.show(.competencies)
    }
    if changed == "class" {
      // The server has it: this one keeps nothing it is sent, so the class opened again would not.
      let sent = {
        self.mac.server.requests.filter { $0.name.hasPrefix("upsert_") }.compactMap {
          String(data: $0.body, encoding: .utf8)
        }
      }
      try await until(tries: 3000) { sent().contains { $0.contains(student.rawValue) && $0.contains(work.rawValue) } }
      return
    }
    try await until { try await level() == 1 }
  }

  // A11: a score typed signed in goes to the server; offline it shows at once and goes when the internet is back; in
  // Demo Mode it shows the same and nothing is sent.
  @Test(arguments: ["demo", "signed in", "offline"])
  func aTypedScoreShowsTheSame(_ way: String) async throws {
    let desk: Desk
    if way == "demo" {
      desk = try mac.desk()
      await desk.open()
      await desk.startDemo()
    } else {
      desk = try await mac.signedIn()
    }
    let model = GradebookModel(desk)
    model.room = 1200
    await model.read()
    if way == "offline" { mac.goOffline() }
    let sheet = try #require(model.sheet)
    let column = try #require(
      sheet.pieces.firstIndex { $0.assessment.scoring == .levels && !$0.assessment.onRubric })
    let sent = mac.server.requests.count { $0.name.hasPrefix("upsert_") }
    func typed() -> Int { mac.server.requests.count { $0.name.hasPrefix("upsert_") } - sent }
    model.choose(Rules.Place(row: 1, column: Double(column)))
    model.type("1")
    try await until { model.box != nil }
    model.endBox("1", isTyped: true, key: "", shift: false)
    try await until {
      await model.read()
      return model.sheet?.rows[1].marks[column].shown.level == 1
    }
    #expect(model.empty == nil && model.sheet?.rows.count == sheet.rows.count)
    if way == "signed in" { try await until { typed() > 0 } }
    guard way == "offline" else { return #expect(way == "signed in" || typed() == 0) }
    mac.goOffline(false)
    try await until { desk.saving?.state == .saved && typed() > 0 }
    await model.read()
    #expect(model.sheet?.rows[1].marks[column].shown.level == 1)
  }

  // A11: a score typed offline is there when the app is opened again with no internet, and goes once when it is back.
  @Test func aScoreTypedOfflineIsKeptOverClosing() async throws {
    mac.keeper.write(mac.server.session())
    let first = try await GradebookOpened.open(mac)
    let column = try first.column(.levels)
    mac.goOffline()
    first.model.choose(Rules.Place(row: 1, column: Double(column)))
    first.model.type("1")
    try await until { first.model.box != nil }
    first.model.endBox("1", isTyped: true, key: "", shift: false)
    try await until { try await first.score(1, column).level == 1 }
    await first.desk.door.engine.stop()

    let again = try await GradebookOpened.open(mac)
    #expect(!again.desk.isDemo)
    #expect(try await again.score(1, column).level == 1)
    // Those before were tried with no internet, and reached no one.
    let tried = mac.server.requests.count
    mac.goOffline(false)
    func sent() -> [Data] { mac.server.requests.dropFirst(tried).filter { $0.name.hasPrefix("upsert_") }.map(\.body) }
    try await until { again.desk.saving?.state == .saved && !sent().isEmpty }
    #expect(Set(sent()).count == sent().count)
    #expect(sent().allSatisfy { String(bytes: $0, encoding: .utf8)?.contains("\"p_value\":1") == true })
  }

  // B5: the Class Average, under every column and at the foot of Overall, is the whole class's during a search.
  @Test(arguments: [Rules.View.scores, .competencies])
  func theClassAverageStaysTheWholeClasssDuringASearch(_ view: Rules.View) async throws {
    let page = try await GradebookOpened.open(mac, view)
    let whole = page.shown.sheet
    page.model.search = whole.rows[6].student.lastName
    await page.model.read()
    let found = page.shown.sheet
    #expect(found.rows.count == 1 && found.rows[0].overall.grades.first?.text != whole.classOverall.text)
    #expect(found.pieces.flatMap(\.columns).map(\.average) == whole.pieces.flatMap(\.columns).map(\.average))
    #expect(found.classOverall == whole.classOverall && !whole.classOverall.text.isEmpty)
  }
}

extension GradebookFrameProofTests {
  /// What keeps the keyboard from the box, for as long as it is held: a view that won't give it up, or another test's
  /// window with its turn to type, which is how a test's box can go without it.
  private func keepsTheKeyboard(when changed: String, from window: NSWindow?) async throws -> NSResponder? {
    switch changed {
    case "page, without the keyboard": return KeepsTheKeyboard(in: window)
    case "page, another window typing":
      let other = NSWindow()
      try await TypingTurn.take(other)
      return other
    default: return nil
    }
  }

  // A6: so is a score typed just as the page is left, or the tab changed, before its box is up. Nothing here keeps
  // the grid.
  @Test(arguments: ["page", "view"]) func savesAScoreTypedAsThePageIsLeft(when changed: String) async throws {
    let page = try await demo()
    defer { page.close() }
    let (desk, classId) = (page.desk, try #require(page.desk.classId))
    try await until { page.sheet?.rows.isEmpty == false }
    let sheet = try #require(page.sheet)
    let column = try #require(
      sheet.pieces.firstIndex { $0.assessment.scoring == .levels && !$0.assessment.onRubric })
    let (student, work) = (sheet.rows[0].student.id, sheet.pieces[column].assessment.id)
    func level() async throws -> Double {
      try await desk.door.readCellShown(classId, studentId: student, assessmentId: work).level
    }
    #expect(try await level() != 1)
    page.grid?.choose(Rules.Place(row: 0, column: Double(column)))
    // The key has its turn only once the page has gone, or the tab has been pressed.
    var isPressed = false
    page.grid?.model.inTurn { try? await until { changed == "page" ? page.grid == nil : isPressed } }
    page.grid?.send(GridKey(name: "1"))
    if changed == "page" { desk.place = .page(.dashboard) } else { page.show(.competencies) }
    isPressed = true
    try await until { try await level() == 1 }
  }
}

/// Has the keyboard, and won't give it up.
private final class KeepsTheKeyboard: NSView {
  convenience init(in window: NSWindow?) {
    self.init(frame: .zero)
    window?.contentView?.addSubview(self)
    window?.makeFirstResponder(self)
  }
  override var acceptsFirstResponder: Bool { true }
  override func resignFirstResponder() -> Bool { false }
}
