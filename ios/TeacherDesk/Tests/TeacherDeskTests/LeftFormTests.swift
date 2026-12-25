import AppKit
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// New Assessment left for a moment, to add a grading category in Class Settings.
@MainActor @Suite(.inTime)
struct LeftFormTests {
  let mac: OneMac
  init() throws { mac = try OneMac() }

  @Test(arguments: [true, false])
  func theFormComesBackAsItWasWithTheNewCategory(_ byItsOwnWayBack: Bool) async throws {
    let page = PageInWindow(try await PageInWindow.demoDesk(mac), at: .page(.assignments))
    defer { page.close() }
    let desk = page.desk
    let classId = try #require(desk.classId)
    desk.makeAssessment()
    try await until { desk.making != nil }
    let form = try #require(desk.making)
    form.did(.title, "Half typed")
    try await until { form.shown.title == "Half typed" }
    desk.leaveForCategories(form)
    #expect(desk.making == nil)
    try await until { page.spoken.canPress(form.formName) }
    _ = try await desk.door.engine.call(
      "saveCategories('\(classId.rawValue)', getCategories('\(classId.rawValue)').concat({ id: 'cat-new', name: 'Fieldwork', weight: 0 }))"
    )
    if byItsOwnWayBack {
      try page.spoken.press(form.formName)
    } else {
      desk.place = .page(.gradebook)
    }
    try await until { desk.making === form }
    #expect(desk.leftForm == nil)
    #expect(form.shown.title == "Half typed")
    try await until { form.shown.categories.contains { $0.name == "Fieldwork" } }
  }

  /// Over a page with no Undo of its own. ⌘Z put the old words on screen while the form kept the ones taken back, and
  /// would have saved them.
  @Test func undoInTheFormTakesBackWhatWouldBeSaved() async throws {
    let at = try await titled()
    defer { at.page.close() }
    let (form, box) = (at.form, at.box)
    let editor = try #require(box.currentEditor() as? NSTextView)
    // The form can take the keyboard again as it opens, and then there is nothing to undo.
    for _ in 0..<5 where !box.stringValue.isEmpty || form.shown.title.isEmpty {
      editor.insertText("Water cycle", replacementRange: NSRange(location: 0, length: editor.string.utf16.count))
      try await until { form.shown.title == "Water cycle" }
      while editor.undoManager?.canUndo == true, !box.stringValue.isEmpty { editor.undoManager?.undo() }
      if box.stringValue.isEmpty { break }
    }
    try #require(box.stringValue.isEmpty)
    try await until { form.shown.title.isEmpty }
    #expect(box.stringValue.isEmpty)
  }

  /// The form answers what is typed a moment later. A letter gone before then stayed in it, and would have been saved.
  @Test func aLetterDeletedAtOnceIsNotSaved() async throws {
    let at = try await titled()
    defer { at.page.close() }
    let (form, box) = (at.form, at.box)
    let editor = try #require(box.currentEditor() as? NSTextView)
    editor.insertText("Water cycle", replacementRange: editor.selectedRange())
    try await until { form.shown.title == "Water cycle" }
    try await Task.sleep(for: .milliseconds(300))
    editor.insertText("s", replacementRange: editor.selectedRange())
    try await Task.sleep(for: .milliseconds(5))
    editor.deleteBackward(nil)
    try await Task.sleep(for: .seconds(1))
    #expect(box.stringValue == "Water cycle")
    #expect(form.shown.title == "Water cycle")
  }

  private struct Titled {
    let page: PageInWindow
    let form: NewAssessmentModel
    let box: NSTextField
  }

  /// New Assessment over the Dashboard, with the keyboard in its title.
  private func titled() async throws -> Titled {
    let page = PageInWindow(try await PageInWindow.demoDesk(mac), at: .page(.dashboard))
    page.desk.makeAssessment()
    try await until { page.desk.making != nil }
    var title: NSTextField?
    try await until {
      title = page.spoken.front.contentView?.all(NSTextField.self).first {
        ($0.placeholderAttributedString?.string ?? $0.placeholderString) == Rules.NewAssessmentLabels.titleExample
      }
      return title != nil
    }
    let window = page.spoken.front
    try await TypingTurn.take(window)
    window.makeFirstResponder(title)
    return Titled(page: page, form: try #require(page.desk.making), box: try #require(title))
  }
}
