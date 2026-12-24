import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.StudentLabels

/// A goal half typed is asked about before the page, the student or the app goes.
@MainActor
struct LeavingTypedTests {
  @Test func wordsHalfTypedAreAskedAboutHoweverTheyWouldBeLost() async throws {
    let page = try await PageInWindow.student(try OneMac())
    defer { page.close() }
    let desk = page.desk
    let here = Place.student(try await page.studentShown().student.id)
    try await page.open(studentTab: "Learner Profile")
    var goal: String?
    try await until {
      goal = page.spoken.words.first { $0.hasPrefix("\(Labels.newGoal): ") }
      return goal != nil
    }
    try page.spoken.press(try #require(goal))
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
}
