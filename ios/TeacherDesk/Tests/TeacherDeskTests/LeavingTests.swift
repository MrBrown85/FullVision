import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// A score still in its box is not lost when the teacher signs out, the server ends the session, or the app quits.
@MainActor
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
    grid.onChoose(Rules.Place(row: 0, column: Double(column)))
    grid.onType("1")
    try await until { grid.field?.text.stringValue == "1" }
    guard case .score(let at)? = grid.shown.chosen(at: Rules.Place(row: 0, column: Double(column))) else {
      throw CancellationError()
    }
    return (page, at.cell)
  }

  /// How often the score has gone to the server.
  private func sent(_ cell: Door.Cell) -> Int {
    mac.server.requests.count { request in
      let body = String(data: request.body, encoding: .utf8) ?? ""
      return request.name.hasPrefix("upsert_") && body.contains(cell.assessmentId.rawValue)
        && body.contains(cell.studentId.rawValue)
    }
  }

  @Test func signingOutCountsTheScoreStillInItsBox() async throws {
    let (page, _) = try await typing()
    defer { page.close() }
    await page.desk.leave()
    #expect(page.desk.leaving?.lost.hasPrefix("2 changes haven’t reached the server yet.") == true)
    #expect(page.desk.phase == .open)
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
}
