import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// New Assessment left for a moment, to add a grading category in Class Settings.
@MainActor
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
    #expect(desk.making == nil && desk.place == .classSettings(classId, tab: "grading"))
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
    #expect(desk.place == .page(byItsOwnWayBack ? .assignments : .gradebook) && desk.leftForm == nil)
    #expect(form.shown.title == "Half typed")
    try await until { form.shown.categories.contains { $0.name == "Fieldwork" } }
  }
}
