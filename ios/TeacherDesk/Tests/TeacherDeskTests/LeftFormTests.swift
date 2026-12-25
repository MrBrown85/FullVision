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
    defer { at.close() }
    let editor = try await typed("Water cycle", at)
    while editor.undoManager?.canUndo == true, !at.box.stringValue.isEmpty { editor.undoManager?.undo() }
    #expect(at.box.stringValue.isEmpty)
    try await until { at.form.shown.title.isEmpty }
    #expect(at.box.stringValue.isEmpty)
  }

  /// The form answers what is typed a moment later. A letter gone before then stayed in it, and would have been saved.
  @Test func aLetterDeletedAtOnceIsNotSaved() async throws {
    let at = try await titled()
    defer { at.close() }
    // How long the form takes to be told, and to answer, differs: one of these falls between the two.
    for gap in [2, 8, 16, 32, 64] {
      var isDeleted = false
      while !isDeleted {
        let editor = try await typed("Water cycle", at)
        editor.insertText("s", replacementRange: editor.selectedRange())
        try await Task.sleep(for: .milliseconds(gap))
        isDeleted = at.box.currentEditor() === editor
        if isDeleted { editor.deleteBackward(nil) }
      }
      try await Task.sleep(for: .milliseconds(700))
      #expect(at.box.stringValue == "Water cycle", "\(gap) ms")
      #expect(at.form.shown.title == "Water cycle", "\(gap) ms")
    }
  }

  @MainActor private struct Titled {
    let page: PageInWindow
    let window: NSWindow
    let form: NewAssessmentModel
    let box: NSTextField

    /// All of the box's words, over what is there.
    @discardableResult func retype(_ words: String) -> NSTextView? {
      window.makeFirstResponder(box)
      let editor = box.currentEditor() as? NSTextView
      editor?.insertText(words, replacementRange: NSRange(location: 0, length: editor?.string.utf16.count ?? 0))
      return editor
    }

    func close() {
      TypingTurn.end(window)
      page.close()
    }
  }

  /// The words typed in an empty title, the form told, and the keyboard still there. The app has one editor for every box,
  /// so another test's form takes it as it opens, and the box's Undo with it: a teacher has one form at a time.
  private func typed(_ words: String, _ at: Titled) async throws -> NSTextView {
    for _ in 0..<20 {
      at.retype("")
      at.window.makeFirstResponder(nil)
      try await until { at.form.shown.title.isEmpty }
      let editor = try #require(at.retype(words))
      try await until { at.form.shown.title == words }
      if at.box.currentEditor() === editor { return editor }
    }
    throw KeyboardGone()
  }
  private struct KeyboardGone: Error {}

  /// New Assessment over the Dashboard, its title found.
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
    return Titled(page: page, window: window, form: try #require(page.desk.making), box: try #require(title))
  }
}
