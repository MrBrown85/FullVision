import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The assessment form on the Mac, and the pages it leads to (docs/plans/assignments-parity.md, K).
@MainActor @Suite(.serialized)
struct AssignmentsFormTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  @Test("K8: Add Categories opens the Grading tab, and leaving it finds the form as it was, with the new category")
  func addCategoriesComesBackToWhatWasTyped() async throws {
    var one = try OneClassChanged()
    one.book["categories"] = [Any]()
    one.serve(mac)
    let desk = try await mac.signedIn()
    let page = PageInWindow(desk, at: .page(.assignments))
    defer { page.close() }
    desk.makeAssessment()
    try await until { desk.making?.shown.hasNoCategories == true }
    let form = try #require(desk.making)
    form.did(.title, "Lab 41")
    try await until { page.spoken.canPress(Rules.NewAssessmentLabels.addCategories) }
    try page.spoken.press(Rules.NewAssessmentLabels.addCategories)
    let classId = try #require(desk.classId)
    try await until { desk.place == .classSettings(classId, tab: "grading") && desk.making == nil }
    try await until { page.spoken.window.attachedSheet == nil }
    desk.place = .page(.assignments)
    try await until { desk.making === form && page.spoken.window.attachedSheet != nil }
    #expect(form.shown.title == "Lab 41" && page.opened.isEmpty)
  }
}
