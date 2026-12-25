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

  /// ⌘Z put the old words on screen while the form kept, and would have saved, the ones taken back.
  @Test func undoInTheFormTakesBackWhatWouldBeSaved() async throws {
    let page = PageInWindow(try await PageInWindow.demoDesk(mac), at: .page(.assignments))
    defer { page.close() }
    page.desk.makeAssessment()
    try await until { page.desk.making != nil }
    let form = try #require(page.desk.making)
    let title = Rules.NewAssessmentLabels.title
    try await until { page.box(title) != nil }
    page.type("", in: title)
    let box = try #require(page.box(title))
    let editor = try #require(box.currentEditor() as? NSTextView)
    for letter in "Water cycle" {
      editor.insertText(String(letter), replacementRange: editor.selectedRange())
      try await Task.sleep(for: .milliseconds(60))
    }
    try await until { form.shown.title == "Water cycle" }
    for _ in 0..<12 where !box.stringValue.isEmpty {
      _ = page.undo()
      try await Task.sleep(for: .milliseconds(60))
    }
    #expect(box.stringValue.isEmpty)
    try await until { form.shown.title.isEmpty }
    for _ in 0..<12 where box.stringValue != "Water cycle" {
      editor.undoManager?.redo()
      try await Task.sleep(for: .milliseconds(60))
    }
    #expect(box.stringValue == "Water cycle")
    try await until { form.shown.title == "Water cycle" }
  }
}
