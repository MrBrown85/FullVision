import AppKit
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.StudentLabels

/// What is half typed on the Student page is asked about before the page, the student or the app goes.
@MainActor @Suite(.inTime)
struct LeavingTypedTests {
  @Test func wordsHalfTypedAreAskedAboutHoweverTheyWouldBeLost() async throws {
    let page = try await PageInWindow.student(try OneMac())
    defer { page.close() }
    let desk = page.desk
    let here = Place.student(try await page.studentShown().student.id)
    try await page.open(studentTab: "Competencies")
    var row: String?
    try await until {
      row = page.spoken.words.first { $0.contains(" scores") && $0.contains(", ") }
      return row != nil
    }
    try page.spoken.press(try #require(row))
    try await page.shows(Labels.overrideProficiency)
    try page.spoken.press(Labels.overrideProficiency)
    let window = page.spoken.window
    var box: NSTextField?
    try await until {
      box = window.contentView?.all(NSTextField.self).first(where: \.isEditable)
      return box != nil
    }
    #expect(!desk.asksToQuit)
    try await TypingTurn.take(window)
    window.makeFirstResponder(box)
    let editor = try #require(box?.currentEditor() as? NSTextView)
    editor.insertText("Use evidence", replacementRange: editor.selectedRange())
    try await until { desk.asksToQuit }
    try await until { try await desk.door.hasUnsaved() }
    func cancels(_ leave: () -> Void) async throws {
      leave()
      try await until { desk.askingTyped != nil }
      #expect(desk.place == here)
      desk.answerTyped(false)
    }
    try await cancels { desk.place = .page(.dashboard) }
    try await cancels { desk.place = .student(Door.StudentId(rawValue: "st2")) }
    try await cancels { Task { #expect(await desk.mayQuit() == false) } }
    #expect(desk.place == here && desk.asksToQuit)
    #expect(window.contentView?.all(NSTextField.self).contains { $0.stringValue == "Use evidence" } == true)
    desk.place = .page(.dashboard)
    try await until { desk.askingTyped != nil }
    if GradebookPictures.folder != nil {
      try await Task.sleep(for: .seconds(1))
      try GradebookPictures().take(page.spoken.front, "leaving-typed")
    }
    desk.answerTyped(true)
    try await until { desk.place == .page(.dashboard) }
    try await until { try await desk.door.hasUnsaved() == false }
    #expect(!desk.asksToQuit)
  }

  /// Each box on the page counts once it differs from what it opened with.
  @Test func eachBoxCountsOnceItIsChanged() async throws {
    let desk = try await PageInWindow.demoDesk(try OneMac())
    let id = Door.CompetencyId(rawValue: "one")
    let start = Door.SelfSaid(step: 2, words: "", goal: "")
    func visit(_ open: (StudentVisit) -> Void) -> StudentVisit {
      let visit = StudentVisit(desk, Door.ClassId(rawValue: "sci8"))
      open(visit)
      #expect(!visit.isUnsaved)
      return visit
    }
    let goal = visit { $0.typing[.goal(id)] = WordsTyped(text: "Read more") }
    goal.typing[.goal(id)]?.text = "Read"
    let reflection = visit { $0.typing[.reflection(id)] = WordsTyped(text: "", confidence: 1) }
    reflection.typing[.reflection(id)]?.confidence = 3
    let level = visit { $0.setting = LevelTyped(id: id, level: 2, reason: "Talked it through") }
    level.setting?.level = 3
    let own = visit { $0.selfTyped = SelfTyped(core: "c", start: start, said: start) }
    own.selfTyped?.said.goal = "Listen"
    #expect([goal, reflection, level, own].map(\.isUnsaved) == [true, true, true, true])
  }
}
