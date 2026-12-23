import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The app as a whole on the Mac: lines J2 and J4 to J6 of docs/plans/settings-parity.md.
@MainActor
struct WholeAppProofTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  // J4: with no internet a line across the top says so, on every page, and it goes when the internet is back.
  @Test func noInternetIsALineAcrossTheTop() async throws {
    let desk = try await mac.signedIn()
    let page = SpokenWindow(DeskWindow(desk: desk))
    defer { page.close() }
    try await until { page.words.contains("All changes saved") }
    #expect(!page.words.contains(Shared.offline))
    mac.goOffline()
    for place in [Page.gradebook, .dashboard] {
      desk.place = .page(place)
      try await until {
        page.words.contains(Shared.offline)
          && page.words.contains("Open It in Today’s FullVision") == (place == .dashboard)
      }
    }
    mac.goOffline(false)
    try await until { !page.words.contains(Shared.offline) }
  }

  /// Marks one student's first piece of work.
  private func mark(_ desk: Desk, _ level: Int) async throws {
    let classId = try #require(desk.classId)
    let student = try #require(try await desk.door.readStudents(classId, order: .lastName).first)
    let piece = try #require(try await desk.door.readAssessments(classId).first)
    let cell = Door.Cell(classId: classId, studentId: student.id, assessmentId: piece.id)
    let row = try #require(piece.rows.first).id
    #expect(try await desk.door.setLevel(cell, rowId: row, level: Door.Level(level: level, plusMinus: 0)).saved)
  }

  // J5: too old to save, a card says so. OK puts it away, the sync dot brings it back, and nothing more is sent until a
  // newer copy opens on this Mac: then every change goes.
  @Test func tooOldToSaveSaysSoAndKeepsEveryChange() async throws {
    let desk = try await mac.signedIn()
    let page = SpokenWindow(DeskWindow(desk: desk))
    defer { page.close() }
    // As PostgREST answers for fv_app_too_old (migrations/2026121720_app_too_old.sql).
    let refusal = #"{"code":"PT503","message":"FullVision was updated.","details":"99","hint":"fv_app_old"}"#
    mac.server.refuse("upsert_tag_score", 503, refusal)
    try await mark(desk, 2)
    try await until { page.words.contains(Shared.updated) && page.words.contains(UpdatedCard.words) }
    try page.press("OK")
    try await until { !page.words.contains(Shared.updated) }
    try page.press(UpdatedCard.said)
    try await until { page.words.contains(Shared.updated) }

    mac.server.allow("upsert_tag_score")
    let tried = mac.server.count("upsert_tag_score")
    try await mark(desk, 3)
    try await Task.sleep(for: .seconds(2))
    #expect(mac.server.count("upsert_tag_score") == tried)
    await desk.quit()
    await desk.door.engine.stop()

    let newer = try mac.desk()
    await newer.open()
    try await until { mac.server.count("upsert_tag_score") > tried && newer.saving?.state == .saved }
    #expect(!newer.isTooOld)
    let sent = mac.server.requests.last { $0.name == "upsert_tag_score" }
    let body = try JSONSerialization.jsonObject(with: try #require(sent).body) as? [String: Any]
    #expect(body?["p_value"] as? Int == 3)
  }

  // J6: the session ends while an observation and a report are half written, and another waits to go. Signed in again, the
  // report is open as it was, the observation is there to finish, and the other is sent.
  @Test func nothingWrittenIsLostWhenTheSessionEnds() async throws {
    let desk = try await mac.signedIn()
    let page = SpokenWindow(DeskWindow(desk: desk))
    defer { page.close() }
    let classId = try #require(desk.classId)
    let students = try await desk.door.readStudents(classId, order: .lastName)
    let abouts = students.prefix(2).map {
      Rules.Subject(classId: classId, studentIds: [$0.id], workId: nil, canChange: false)
    }
    mac.server.refuse("create_observation", 401, #"{"code":"PGRST301","message":"JWT expired"}"#)
    mac.server.refuse("token", 400, #"{"error_code":"refresh_token_not_found","msg":"Invalid Refresh Token"}"#)
    let half = try #require(await Observing.open(abouts[1], desk))
    half.typed("Half a thought", caret: 14, isPlain: false)
    desk.isReporting = true
    try await until { page.window.attachedSheet?.firstResponder is NSTextView }
    let box = try #require(page.window.attachedSheet?.firstResponder as? NSTextView)
    box.insertText("Half a report", replacementRange: box.selectedRange())
    try await until { desk.reportTyped == "Half a report" }
    let whole = try #require(await Observing.open(abouts[0], desk))
    whole.typed("Written as it ended", caret: 19, isPlain: false)
    await whole.add()
    try await until { desk.phase == .signIn && page.canPress("Try Demo Mode") }
    let refused = mac.server.count("create_observation")

    mac.server.allow("token")
    mac.server.allow("create_observation")
    await desk.steps.signIn(StandInServer.password)
    try await until { mac.server.count("create_observation") == refused + 1 }
    let sent = try #require(mac.server.requests.last { $0.name == "create_observation" })
    #expect(String(bytes: sent.body, encoding: .utf8)?.contains("Written as it ended") == true)
    try await until { page.window.attachedSheet?.contentView?.all(NSTextView.self).first?.string == "Half a report" }
    #expect(await Observing.open(abouts[1], desk)?.draft.text == "Half a thought")
    try page.press("Cancel")
    try await until { page.window.attachedSheet == nil && desk.reportTyped.isEmpty }
  }

  // J2: view choices go to the server, leave this Mac with the teacher, and are back when they sign in again.
  @Test func viewChoicesComeBackAfterSigningOut() async throws {
    let desk = try await mac.signedIn()
    let classId = try #require(desk.classId)
    try await desk.door.setRosterOrder(classId, order: .firstName)
    try await desk.door.setNewestFirst(false)
    try await desk.door.setNamesWidth(260)
    await desk.keepList(open: false)
    await desk.leave()
    #expect(desk.phase == .signIn)
    desk.steps.email = "t@example.ca"
    #expect(!mac.kept.contains { mac.store.get($0)?.contains("gb_nameWidth") == true })
    // What the server then has: each save laid over the last (migrations/2026112404_teacher_preferences_patch.sql).
    var view: [String: Any] = [:]
    for save in mac.server.requests where save.name == "patch_teacher_preferences" {
      let body = try JSONSerialization.jsonObject(with: save.body) as? [String: Any]
      let patch = body?["p_patch"] as? [String: [String: [String: Any]]]
      view.merge(try #require(patch?["dashboard_prefs"]?["view"])) { $1 }
    }
    mac.server.answer(
      "bootstrap_teacher",
      [
        "id": "aaaaaaaa-0000-4000-8000-00000000000a", "email": "t@example.ca",
        "preferences": ["dashboard_prefs": ["view": view]],
      ])
    await desk.steps.signIn(StandInServer.password)
    #expect(desk.phase == .open && !desk.isListOpen)
    #expect(try await desk.door.readRosterOrder(classId) == .firstName)
    #expect(try await !desk.door.readNewestFirst())
    #expect(try await desk.door.readNamesWidth() == 260)
  }
}
