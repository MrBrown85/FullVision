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
    let page = PageInWindow(try await PageInWindow.demoDesk(mac), at: .page(.dashboard))
    defer { page.close() }
    page.desk.makeAssessment()
    try await until { page.desk.making != nil }
    let form = try #require(page.desk.making)
    var title: NSTextField?
    try await until {
      title = page.spoken.front.contentView?.all(NSTextField.self).first {
        ($0.placeholderAttributedString?.string ?? $0.placeholderString) == Rules.NewAssessmentLabels.titleExample
      }
      return title != nil
    }
    let box = try #require(title)
    let window = page.spoken.front
    try await TypingTurn.take(window)
    window.makeFirstResponder(box)
    let editor = try #require(box.currentEditor() as? NSTextView)
    let undos = try #require(editor.undoManager)
    editor.insertText("Water cycle", replacementRange: editor.selectedRange())
    try await until { form.shown.title == "Water cycle" }
    while undos.canUndo, !box.stringValue.isEmpty { undos.undo() }
    #expect(box.stringValue.isEmpty)
    try await until { form.shown.title.isEmpty }
    #expect(box.stringValue.isEmpty)
    while undos.canRedo, box.stringValue != "Water cycle" { undos.redo() }
    #expect(box.stringValue == "Water cycle")
    try await until { form.shown.title == "Water cycle" }
    // A letter taken back before the form has answered for it.
    editor.insertText("s", replacementRange: editor.selectedRange())
    try await Task.sleep(for: .milliseconds(5))
    editor.deleteBackward(nil)
    try await Task.sleep(for: .milliseconds(600))
    #expect(box.stringValue == "Water cycle" && form.shown.title == "Water cycle")
  }
}
