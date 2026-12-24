import AppKit
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The class on screen stays until the next is ready (Colin, Dec 24 2026). Nothing can be done to it meanwhile.
@MainActor
struct ClassOnItsWayTests {
  let mac: OneMac
  init() throws { mac = try OneMac() }

  /// The Gradebook of the first of two classes, with the next held back once it is picked.
  private func held() async throws -> (page: GradebookWindow, next: Door.ClassId) {
    let one = try OneClassChanged()
    one.serve(mac, others: [one.another(2, "Another Class")])
    let page = try await GradebookWindow(try await mac.signedIn())
    try await until { page.sheet?.rows.isEmpty == false && mac.server.count("note_course_opened") == 1 }
    mac.server.hold("get_class_bundle")
    // The app lets go of a page by itself after 3 seconds, and may then show the new class as this Mac last had it.
    _ = try await page.desk.door.engine.call(
      "(() => { const was = setTimeout; setTimeout = (run, ms, ...a) => (ms === 3000 ? 0 : was(run, ms, ...a)); })()")
    return (page, try #require(page.desk.classes.map(\.id).first { $0 != page.desk.classId }))
  }

  /// Every mark a class keeps, read from the data layer.
  private func kept(_ id: Door.ClassId, _ desk: Desk) async throws -> String? {
    try await desk.door.engine.call("[getScores('\(id.rawValue)'), getAssignmentStatuses('\(id.rawValue)')]")
  }
  private var saves: Int {
    mac.server.requests.count {
      $0.name.hasPrefix("upsert_") || $0.name.hasPrefix("set_") || $0.name.hasPrefix("clear_")
    }
  }

  @Test func nothingIsDoneToTheOneOnScreen() async throws {
    let (page, next) = try await held()
    defer { page.close() }
    let (desk, grid, sheet) = (page.desk, try #require(page.grid), try #require(page.sheet))
    let old = try #require(desk.classId)
    let column = try #require(
      sheet.pieces.firstIndex { $0.assessment.scoring == .levels && !$0.assessment.onRubric })
    grid.choose(Rules.Place(row: 0, column: Double(column)))
    let lines = PageInWindow(desk, showing: ClassActions(desk: desk))
    defer { lines.close() }
    let settings = Rules.DashboardLabels.classSettings
    try await until { lines.spoken.canPress(settings) }
    let (was, sent) = (try await kept(old, desk), saves)

    let asked = mac.server.count("get_class_bundle")
    let opening = Task { await desk.openClass(next) }
    try await until { mac.server.count("get_class_bundle") > asked }
    let box = grid.cells.box(1, column)
    try page.press("4")
    try page.click(grid.cells.convert(NSPoint(x: box.midX, y: box.midY), to: nil))
    let names = try #require(page.names)
    let name = names.convert(names.rect(ofRow: 1), to: nil)
    try page.click(NSPoint(x: name.midX, y: name.midY))
    try await Task.sleep(for: .milliseconds(300))
    #expect(desk.classId == old && grid.field == nil)
    #expect(desk.place == .page(.gradebook))
    #expect(!lines.spoken.canPress(settings))
    #expect(saves == sent)

    mac.server.letGo("get_class_bundle")
    await opening.value
    #expect(desk.classId == next && desk.place == .page(.gradebook))
    // The server gives both classes the same marks.
    #expect(try await kept(old, desk) == was)
    #expect(try await kept(next, desk) == was && saves == sent)
    try await until { lines.spoken.canPress(settings) }
  }

  @Test func theClassPickedLastIsTheOneThatOpens() async throws {
    let (page, next) = try await held()
    defer { page.close() }
    let old = try #require(page.desk.classId)
    let asked = mac.server.count("get_class_bundle")
    let opening = Task { await page.desk.openClass(next) }
    try await until { mac.server.count("get_class_bundle") > asked }
    let back = Task { await page.desk.openClass(old) }
    try await Task.sleep(for: .milliseconds(100))
    mac.server.letGo("get_class_bundle")
    await opening.value
    await back.value
    #expect(page.desk.classId == old && !page.desk.isWaiting)
    #expect(try await page.desk.door.openClassId() == old)
  }
}
