import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// A score still in its box is not lost when the teacher signs out, the server ends the session, or the app quits.
@MainActor @Suite(.inTime)
struct LeavingTests {
  let mac: OneMac
  init() throws { mac = try OneMac() }

  /// The Gradebook on screen with no internet, and a 1 in the box over the first score that takes one.
  private func typing() async throws -> (GradebookWindow, Door.Cell) {
    let page = try await GradebookWindow(try await mac.signedIn())
    // The note that the class was opened goes on its own: sent now, so the score is all that waits.
    try await until { mac.server.count("note_course_opened") == 1 && page.sheet?.rows.isEmpty == false }
    mac.goOffline()
    let (grid, sheet) = (try #require(page.grid), try #require(page.sheet))
    let column = try #require(
      sheet.pieces.firstIndex { $0.assessment.scoring == .levels && !$0.assessment.onRubric })
    // While another test types, no box here is given the keyboard, and one without it isn't closed by a lock.
    try await TypingTurn.take(try #require(grid.window))
    grid.choose(Rules.Place(row: 0, column: Double(column)))
    grid.send(GridKey(name: "1"))
    try await until { grid.field?.text.stringValue == "1" }
    guard case .score(let at)? = grid.shown.chosen(at: Rules.Place(row: 0, column: Double(column))) else {
      throw CancellationError()
    }
    return (page, at.cell)
  }

  @Test("While the page takes no changes, neither a key nor a click does anything to a score, and then both do")
  func lockedPage() async throws {
    let (page, _) = try await typing()
    defer { page.close() }
    let (grid, window) = (try #require(page.grid), try #require(page.grid?.window))
    page.desk.isLeaving = true
    try await until { grid.isLocked && grid.field == nil && !grid.isBusy }
    let place = grid.marks.place
    let other = grid.cells.box(1, 0)
    try page.press("4")
    try page.click(grid.cells.convert(NSPoint(x: other.midX, y: other.midY), to: nil))
    try await Task.sleep(for: .milliseconds(300))
    #expect(grid.field == nil && grid.marks.place == place)
    page.desk.isLeaving = false
    try await until { window.firstResponder === grid }
    try page.press("4")
    try await until { grid.field?.text.stringValue == "4" }
  }

  @Test("A score in its box is saved as the page locks, though another window has taken the keyboard")
  func lockedWithNoKeyboard() async throws {
    let (page, cell) = try await typing()
    defer { page.close() }
    let (grid, window) = (try #require(page.grid), try #require(page.grid?.window))
    // SwiftUI has one editor for every box in the app: another window's takes it, and this box is never told.
    grid.field?.text.abortEditing()
    window.makeFirstResponder(nil)
    #expect(grid.field?.text.stringValue == "1")
    page.desk.isLeaving = true
    try await until { grid.isLocked && grid.field == nil && !grid.isBusy }
    #expect(try await !page.desk.door.readMark(cell).levels.isEmpty)
    page.desk.isLeaving = false
    try await until { window.firstResponder === grid }
  }

  /// How often the score has gone to the server.
  private func sent(_ cell: Door.Cell) -> Int {
    mac.server.requests.count { request in
      let body = String(data: request.body, encoding: .utf8) ?? ""
      return request.name.hasPrefix("upsert_") && body.contains(cell.assessmentId.rawValue)
        && body.contains(cell.studentId.rawValue)
    }
  }

  @Test("A score in its box as its page closes is saved")
  func closedPage() async throws {
    let (page, cell) = try await typing()
    defer { page.close() }
    page.desk.place = .page(.dashboard)
    try await until { page.grid == nil }
    await page.desk.finish()
    #expect(try await !page.desk.door.readMark(cell).levels.isEmpty)
  }

  @Test func signingOutCountsTheScoreStillInItsBox() async throws {
    let (page, _) = try await typing()
    defer { page.close() }
    await page.desk.leave()
    #expect(page.desk.leaving?.lost.hasPrefix("2 changes haven’t reached the server yet.") == true)
    #expect(page.desk.phase == .open)
  }

  // B7: a grade on its way back, which could still be kept, is taken back as the teacher signs out.
  @Test func signingOutTakesTheGradeBackFirst() async throws {
    var one = try OneClassChanged()
    one.course.merge(["student_page_enabled": true, "return_grades": "on_return"]) { $1 }
    one.serve(mac)
    let desk = try await mac.signedIn()
    let (door, classId) = (desk.door, try #require(desk.classId))
    let student = try #require(try await door.readStudents(classId, order: .lastName).first).id
    let piece = try #require(try await door.readAssessments(classId).first)
    let cell = Door.Cell(classId: classId, studentId: student, assessmentId: piece.id)
    let row = try #require(piece.rows.first).id
    #expect(try await door.setLevel(cell, rowId: row, level: Door.Level(level: 2, plusMinus: 1)).saved)
    #expect(try await door.returnGrades(classId, assessmentId: piece.id, studentIds: [student]))
    try await door.takeBackSoon(classId, assessmentId: piece.id, studentId: student)
    #expect(mac.server.count("take_back_return") == 0)
    await desk.leave()
    try await until { mac.server.count("logout") == 1 }
    let names = mac.server.requests.map(\.name)
    #expect(names.firstIndex(of: "take_back_return") ?? .max < names.firstIndex(of: "logout") ?? 0)
  }

  @Test func aSessionTheServerEndedKeepsTheScoreStillInItsBox() async throws {
    let (page, cell) = try await typing()
    defer { page.close() }
    let desk = page.desk
    mac.server.refuse("token", 400, #"{"error_code":"refresh_token_not_found","msg":"Invalid Refresh Token"}"#)
    mac.server.refuse("upsert_tag_score", 401, #"{"code":"PGRST301","message":"JWT expired"}"#)
    mac.goOffline(false)
    _ = await desk.account.refresh()
    try await until { desk.phase == .signIn }
    let refused = sent(cell)
    mac.server.allow("token")
    mac.server.allow("upsert_tag_score")
    await desk.steps.signIn(StandInServer.password)
    try await until { sent(cell) > refused }
  }

  // The app opened again has the score that was in its box, and the grade that was on its way back is back.
  @Test func quittingSavesTheBoxAndTakesTheGradeBack() async throws {
    let page = try await GridInWindow(mac)
    let (test, lab) = (try page.column("sci8q12"), try page.column("sci8a21"))
    page.grid.menus.titleChose(.return, try page.work(lab))
    try await until {
      try await page.settle()
      return page.sheet.pieces[lab].returns.isEmpty && page.model.told == nil
    }
    let maya = try page.row("Maya")
    let given = page.page.cell(maya, lab)
    page.grid.menus.cellChose(.takeBack, try page.score(Rules.Place(row: Double(maya), column: Double(lab))))
    try await page.settle()
    try await page.choose(0, test)
    try await page.press("7")
    await page.desk.quit()
    await page.desk.door.engine.stop()

    let again = try await GridInWindow(mac)
    #expect(try await again.saved(0, test).points == 7)
    #expect(
      try await again.desk.door.readReturned(
        given.classId, assessmentId: given.assessmentId, studentIds: [given.studentId]
      ).names.isEmpty)
  }
}
