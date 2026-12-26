import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// A score whose save fails stays in its box, and goes with the next try.
@MainActor @Suite(.inTime)
struct KeptBoxesTests {
  let mac: OneMac
  init() throws { mac = try OneMac() }

  private func breaks(_ rule: String, _ desk: Desk) async throws {
    _ = try await desk.door.engine.call(
      "void (globalThis.was = FullVisionRules.\(rule), FullVisionRules.\(rule) = () => { throw new Error('No room.'); })"
    )
  }
  private func mends(_ rule: String, _ desk: Desk) async throws {
    _ = try await desk.door.engine.call("void (FullVisionRules.\(rule) = globalThis.was)")
  }

  @Test func onAnOpenCard() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let model = AssignmentsModel(desk, try #require(desk.classId))
    let cell = Door.Cell(
      classId: model.classId, studentId: Door.StudentId(rawValue: "st1"),
      assessmentId: Door.AssessmentId(rawValue: "sci8q12"))
    let was = try await desk.door.readMark(cell).points
    let box = CardBox(cell: cell, what: .score(called: "Ana"))
    try await breaks("cardScoreLeft", desk)
    model.boxes.type("7", in: box, saved: "")
    model.boxes.leave(box)
    await model.finish()
    #expect(model.boxes.text(in: box, saved: "") == "7")
    #expect(try await desk.door.readMark(cell).points == was)
    // The dot says so until it goes through (Colin, Dec 24 2026).
    try await until { desk.dot?.state == .problem }
    try await mends("cardScoreLeft", desk)
    model.boxes.leave(box)
    await model.finish()
    #expect(try await desk.door.readMark(cell).points == 7 && !model.boxes.isTyped(box))
    try await until { desk.dot?.state != .problem }
  }

  @Test func inTheGrader() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open(0, "sci8q12")
    let cell = grader.shown.cell
    let was = try await page.desk.door.readMark(cell).points
    try await breaks("scoreLeft", page.desk)
    grader.type("7", was: grader.saved(in: .score), in: .score, on: grader.place)
    grader.leave()
    try await page.settle()
    #expect(grader.typed?.text == "7")
    #expect(try await page.desk.door.readMark(cell).points == was)
    try await mends("scoreLeft", page.desk)
    grader.type("8", was: grader.saved(in: .score), in: .score, on: grader.place)
    grader.leave()
    try await until { try await page.desk.door.readMark(cell).points == 8 && grader.typed == nil }
  }
}
