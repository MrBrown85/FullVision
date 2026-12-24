import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Opening the Gradebook, and its toolbar, on the Mac: lines A and B of docs/plans/gradebook-parity.md.
@MainActor
struct GradebookFrameProofTests {
  let mac: OneMac

  init() throws { mac = try OneMac() }

  private func demo() async throws -> GradebookWindow {
    let desk = try mac.desk()
    await desk.open()
    await desk.startDemo()
    return try await GradebookWindow(desk)
  }

  // A4: a draft is not on the page, in either view, and nothing else goes with it.
  @Test func leavesDraftAssessmentsOut() async throws {
    var one = try OneClassChanged()
    var work = one.list("assessments")
    let titles = work.compactMap { $0["title"] as? String }
    work[4]["is_draft"] = true
    one.book["assessments"] = work
    one.serve(mac)
    let desk = try await mac.signedIn()
    let model = GradebookModel(desk)
    model.room = 1200
    for view in [Rules.View.scores, .competencies] {
      await model.read()
      model.view = view
      await model.read()
      let shown = try #require(model.sheet).pieces.map(\.assessment.title)
      #expect(Set(shown) == Set(titles).subtracting([titles[4]]) && shown.count == titles.count - 1)
    }
  }

  // A5: another class starts afresh: no search, no Show Only This Student, no Show.
  @Test func anotherClassStartsWithNoFilters() async throws {
    let one = try OneClassChanged()
    let other = one.another(2, "Another Class")
    one.serve(mac, others: [other])
    let page = try await GradebookWindow(try await mac.signedIn())
    defer { page.close() }
    let first = try #require(page.desk.classId)
    try await until { page.sheet?.rows.count == 5 }
    let student = try #require(page.sheet?.rows[1].student)
    page.grid?.menus.nameChose("only", student.id)
    try await until { page.sheet?.rows.map(\.student.id) == [student.id] }
    try await page.write(student.lastName)
    try await until { page.search?.stringValue == student.lastName }
    let next = try #require(page.desk.classes.map(\.id).first { $0 != first })
    await page.desk.openClass(next)
    try await until { page.desk.classId == next && page.sheet?.rows.count == 5 }
    #expect(page.search?.stringValue.isEmpty == true)
    await page.desk.openClass(first)
    try await until { page.desk.classId == first && page.sheet?.rows.count == 5 }
    #expect(page.search?.stringValue.isEmpty == true && page.sheet?.show == .all)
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
    case "show": try page.pressInBar(2)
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

  // A8: with no students, no assessments, or neither, the page says so, and how to add them.
  @Test(arguments: [
    (false, true, "No students in this class yet."),
    (true, false, "No assessments in this class yet. Add one with + New Assessment."),
    (false, false, "This class has no students or assessments yet."),
  ])
  func saysWhatAnEmptyClassNeeds(_ hasStudents: Bool, _ hasWork: Bool, _ words: String) async throws {
    var one = try OneClassChanged()
    for name in ["score_rows", "tag_rows"] { one.book[name] = [Any]() }
    if !hasStudents { one.book["students"] = [Any]() }
    if !hasWork { one.book["assessments"] = [Any]() }
    one.serve(mac)
    let desk = try await mac.signedIn()
    let model = GradebookModel(desk)
    model.room = 1200
    await model.read()
    #expect(model.empty?.text == words)
    #expect(model.empty?.wayOut == (hasStudents ? nil : .addStudents))
    let page = try await GradebookWindow(desk)
    defer { page.close() }
    guard !hasStudents else { return }
    // Add Students opens this class's own settings, on its students.
    try await until { page.buttonsInPage.count == 1 }
    try page.click(page.buttonsInPage[0])
    let classId = try #require(desk.classId)
    try await until { desk.place == .classSettings(classId, tab: "students") }
    #expect(page.opened.isEmpty && page.grid == nil)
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

  // B1: the class picker leaves out an archived class, unless it is the one asked about as open.
  @Test func theClassPickerLeavesArchivedClassesOut() async throws {
    let one = try OneClassChanged()
    let old = one.another(3, "Old Class", archived: true)
    one.serve(mac, others: [one.another(2, "Another Class"), old])
    let page = try await GradebookWindow(try await mac.signedIn())
    defer { page.close() }
    try await until { page.picker?.itemTitles.count == 2 }
    #expect(page.picker?.itemTitles.contains { $0.contains("Another Class") } == true)
    #expect(page.picker?.itemTitles.contains { $0.contains("Old Class") } == false)
    let oldId = Door.ClassId(rawValue: try #require(old["id"] as? String))
    #expect(try await page.desk.door.readPicker(oldId).map(\.id).contains(oldId))
  }

  // B2: Scores and Competencies switch, and the sort, the search and who is shown hold across it.
  @Test func theSortAndTheFiltersHoldFromOneViewToTheOther() async throws {
    let page = try await demo()
    defer { page.close() }
    try await until { page.sheet?.rows.count == 27 }
    let order = try #require(page.sheet?.rows.map(\.student.id))
    try page.pressInBar(1)
    try await page.write("a")
    try await until { page.sheet?.show == .toGrade && (page.sheet?.rows.count ?? 27) < 20 }
    try page.click(page.sortByStudent())
    try await until { page.sheet?.sorts.student.order == "Last Name Z–A" }
    let rows = try #require(page.sheet?.rows.map(\.student.id))
    #expect(rows == order.reversed().filter(rows.contains) && rows.count > 1)
    for view in [Rules.View.competencies, .scores] {
      page.show(view)
      try await until { page.grid?.shown.layout.view == view }
      #expect(page.sheet?.rows.map(\.student.id) == rows)
      #expect(page.sheet?.show == .toGrade && page.search?.stringValue == "a")
    }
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

  // B14: Show's counts follow a score at once, and are the same whichever is pressed.
  @Test func showsCountsFollowAScoreAndNotWhatIsPressed() async throws {
    let page = try await demo()
    defer { page.close() }
    let counts = { page.sheet?.shows.map(\.count) ?? [] }
    try await until { counts().count == 4 }
    let before = counts()
    for (button, show) in [(1, Rules.Show.toGrade), (2, .toReturn), (3, .questions), (0, .all)] {
      try page.pressInBar(button)
      try await until { page.sheet?.show == show }
      #expect(counts() == before)
    }
    let sheet = try #require(page.sheet)
    let column = try #require(
      sheet.pieces.indices.first { at in
        sheet.pieces[at].assessment.scoring == .levels && sheet.rows.contains { $0.marks[at].waiting.toGrade }
      })
    let (row, work) = (
      try #require(sheet.rows.first { $0.marks[column].waiting.toGrade }), sheet.pieces[column].assessment
    )
    let cell = Door.Cell(classId: try #require(page.desk.classId), studentId: row.student.id, assessmentId: work.id)
    for criterion in work.rows {
      #expect(
        try await page.desk.door.setLevel(cell, rowId: criterion.id, level: Door.Level(level: 3, plusMinus: 0)).saved)
    }
    try await until { counts().count == 4 && counts()[1] == before[1].map { $0 - 1 } }
  }

  // B17: + New Assessment opens the form, on this class.
  @Test func newAssessmentOpensTheForm() async throws {
    let page = try await demo()
    defer { page.close() }
    try await until { page.sheet?.shows.count == 4 }
    try page.pressInBar(4)
    try await until { page.desk.making != nil }
    #expect(page.desk.making?.classId == page.desk.classId && page.opened.isEmpty)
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

  // A6: so is a score typed just as the page is left, before its box is up. Nothing here keeps the grid.
  @Test func savesAScoreTypedAsThePageIsLeft() async throws {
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
    // The key has its turn only once the page has gone.
    page.grid?.model.inTurn { try? await until { page.grid == nil } }
    page.grid?.send(GridKey(name: "1"))
    desk.place = .page(.dashboard)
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
