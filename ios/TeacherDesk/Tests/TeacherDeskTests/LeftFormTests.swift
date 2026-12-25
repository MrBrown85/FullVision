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
    try await page.type("Water cycle", into: Rules.NewAssessmentLabels.title)
    let box = try #require(page.field(Rules.NewAssessmentLabels.title))
    let undos = try #require(box.currentEditor()?.undoManager)
    try await until { form.shown.title == "Water cycle" }
    undos.undo()
    try #require(box.stringValue.isEmpty)
    try await until { form.shown.title.isEmpty }
    undos.redo()
    #expect(box.stringValue == "Water cycle")
    try await until { form.shown.title == "Water cycle" }
  }
}
