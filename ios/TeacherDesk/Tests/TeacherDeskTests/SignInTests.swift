import Foundation
import SwiftUI
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Signing in and out, on a Mac that reaches a stand-in server.
@MainActor
struct SignInTests {
  private let mac: OneMac

  init() throws { mac = try OneMac() }

  @Test func opensTheTeachersOwnClassesAndAgainWithNoInternet() async throws {
    let desk = try mac.desk()
    await desk.open()
    #expect(desk.phase == .signIn)
    desk.steps.email = " t@example.ca "
    await desk.steps.signIn(StandInServer.password)
    #expect(desk.phase == .open)
    #expect(!desk.isDemo)
    #expect(desk.teacherName == "Ms. Test")
    #expect(desk.classes.count == 1)
    let classId = try #require(desk.classId)

    mac.goOffline()
    let again = try mac.desk()
    await again.open()
    #expect(again.phase == .open)
    #expect(again.classId == classId)
    #expect(try await again.door.readRoster(classId).isEmpty == false)
  }

  @Test func aWrongPasswordSaysSoAndSignsNobodyIn() async throws {
    let desk = try mac.desk()
    await desk.open()
    desk.steps.email = "t@example.ca"
    await desk.steps.signIn("wrong")
    #expect(desk.steps.problem == "Invalid login credentials")
    #expect(desk.phase == .signIn)
    #expect(!desk.steps.isBusy)
    #expect(mac.keeper.read() == nil)
  }

  @Test func anAddressNotConfirmedGoesToCheckYourInbox() async throws {
    let desk = try mac.desk()
    await desk.open()
    mac.server.refuse("token", 400, #"{"error_code":"email_not_confirmed","msg":"Email not confirmed"}"#)
    desk.steps.email = "t@example.ca"
    await desk.steps.signIn("x")
    #expect(desk.steps.card == .inbox)
    #expect(desk.steps.resendAt < .now)
    mac.server.refuse(
      "resend", 429, #"{"msg":"For security purposes, you can only request this after 43 seconds."}"#)
    await desk.steps.resend()
    #expect(desk.steps.problem == "Wait a moment before sending another email.")
    #expect(desk.steps.resendAt > .now.addingTimeInterval(40))
  }

  @Test func creatingAnAccountChecksThePasswordAndEndsThreeWays() async throws {
    let desk = try mac.desk()
    await desk.open()
    let steps = try #require(desk.steps)
    (steps.email, steps.name) = ("t@example.ca", "Ms. Test")
    await steps.createAccount("short", "short")
    #expect(steps.problem == "Use at least 6 characters for your password.")
    await steps.createAccount("long enough", "long enoug")
    #expect(steps.problem == "Passwords do not match.")
    #expect(mac.server.count("signup") == 0)

    mac.server.answer("signup", ["id": "x", "identities": []])
    await steps.createAccount("long enough", "long enough")
    #expect(steps.card == .signIn)
    #expect(steps.problem == "You already have an account with this email. Sign in below.")

    mac.server.answer("signup", ["id": "x", "identities": [["id": "y"]]])
    await steps.createAccount("long enough", "long enough")
    #expect(steps.card == .inbox)
    #expect(steps.resendAt > .now.addingTimeInterval(55))
    #expect(
      mac.server.requests.last?.query["redirect_to"] == "https://fullvision.ca/login.html?confirmed=1")
  }

  @Test func forgotPasswordNeedsTheAddressFirst() async throws {
    let desk = try mac.desk()
    await desk.open()
    await desk.steps.sendResetLink()
    #expect(desk.steps.problem == "Enter your email address first, then choose Forgot password?")
    desk.steps.email = "t@example.ca"
    await desk.steps.sendResetLink()
    #expect(desk.steps.news == "Password reset email sent. Check your inbox.")
    #expect(mac.server.requests.last?.query["redirect_to"] == "https://fullvision.ca/login.html?reset=1")
  }

  @Test func signingOutLeavesNothingOnTheMac() async throws {
    let desk = try await mac.signedIn()
    #expect(mac.kept.contains { $0.hasPrefix("gb-") })
    await desk.leave()
    #expect(desk.phase == .signIn)
    #expect(desk.classes.isEmpty && desk.classId == nil && desk.teacherName == nil)
    #expect(mac.keeper.read() == nil)
    try await until { mac.server.count("logout") == 1 }
    #expect(mac.server.requests.last { $0.name == "logout" }?.query["scope"] == "local")
    // What a new Mac writes as the data layer loads: no classes, and no one's saves.
    #expect(Set(mac.kept).isSubset(of: ["gb-courses", "fv-sync-owner-v1"]))
    #expect(mac.store.get("gb-courses") ?? "{}" == "{}")

    let again = try mac.desk()
    await again.open()
    #expect(again.phase == .signIn)
  }

  @Test func nothingStillOnItsWayIsWrittenAfterSigningOut() async throws {
    let desk = try await mac.signedIn()
    let classId = try #require(desk.classId)
    mac.server.pause("get_class_bundle", .milliseconds(700))
    let door = desk.door
    let late = Task { try await door.openClass(classId) }
    let reread = Task { _ = try await door.openFullVision() }
    try await until { mac.server.count("get_class_bundle") >= 2 }
    await desk.leave(isForced: true)
    let after = mac.kept
    try await Task.sleep(for: .seconds(1))
    #expect(mac.kept == after)
    #expect(!mac.kept.contains { $0.contains("scores") || $0.contains("students") })
    _ = await (late.result, reread.result)  // both ended: neither is left waiting for good
  }

  @Test func signingOutWithAMarkNotSentAsksFirst() async throws {
    let desk = try await mac.signedIn()
    try await markOne(desk)
    await desk.leave(for: .signUp)
    let leaving = try #require(desk.leaving)
    #expect(leaving.lost.hasPrefix("1 change hasn’t reached the server yet."))
    #expect(desk.phase == .open && !desk.isLeaving)
    desk.leaving = nil

    await desk.leave(for: leaving.card, isForced: true)
    #expect(desk.phase == .signIn)
    #expect(desk.steps.card == .signUp)
  }

  @Test func aSessionTheServerEndedComesBackToSignInAndKeepsWhatWasNotSent() async throws {
    let desk = try await mac.signedIn()
    desk.place = .page(.gradebook)
    try await markOne(desk)
    mac.server.refuse("token", 400, #"{"error_code":"refresh_token_not_found","msg":"Invalid Refresh Token"}"#)
    mac.server.refuse("upsert_tag_score", 401, #"{"code":"PGRST301","message":"JWT expired"}"#)
    mac.goOffline(false)
    try await until { desk.phase == .signIn && !mac.kept.contains { $0.hasPrefix("gb-scores") } }
    #expect(desk.steps.email == "t@example.ca")
    #expect(desk.steps.problem?.hasPrefix("Your session has ended.") == true)
    #expect(mac.keeper.read() == nil)
    let refused = mac.server.count("upsert_tag_score")

    mac.server.allow("token")
    mac.server.allow("upsert_tag_score")
    await desk.steps.signIn(StandInServer.password)
    #expect(desk.phase == .open)
    #expect(desk.place == .page(.gradebook))
    try await until { mac.server.count("upsert_tag_score") == refused + 1 }
  }

  @Test func demoModeKeepsWhatAnEndedSessionCouldNotSend() async throws {
    let desk = try await mac.signedIn()
    try await markOne(desk)
    mac.server.refuse("token", 400, #"{"error_code":"refresh_token_not_found","msg":"Invalid Refresh Token"}"#)
    mac.server.refuse("upsert_tag_score", 401, #"{"code":"PGRST301","message":"JWT expired"}"#)
    mac.goOffline(false)
    try await until { desk.phase == .signIn }
    await desk.startDemo()
    await desk.leave()
    #expect(desk.phase == .signIn)
    let refused = mac.server.count("upsert_tag_score")

    mac.server.allow("token")
    mac.server.allow("upsert_tag_score")
    desk.steps.email = "t@example.ca"
    await desk.steps.signIn(StandInServer.password)
    try await until { mac.server.count("upsert_tag_score") == refused + 1 }
  }

  @Test func anAccountSetToBeDeletedAsksEveryTimeUntilAnswered() async throws {
    mac.server.answer(
      "bootstrap_teacher", ["id": "aaaaaaaa-0000-4000-8000-00000000000a", "deleted_at": "2026-12-01T18:00:00Z"])
    let first = try mac.desk()
    await first.open()
    await first.steps.signIn(StandInServer.password)
    first.steps.email = "t@example.ca"
    await first.steps.signIn(StandInServer.password)
    #expect(first.restoring == "December 31, 2026")
    #expect(first.phase == .signIn)
    #expect(mac.keeper.read() == nil)  // Closed now, the app asks again when they next sign in.

    await first.answerRestore(false)
    #expect(first.steps.news?.hasPrefix("Account deletion left in place.") == true)
    #expect(mac.server.count("restore_teacher") == 0)

    await first.steps.signIn(StandInServer.password)
    await first.answerRestore(true)
    #expect(mac.server.count("restore_teacher") == 1)
    #expect(first.phase == .open)
    #expect(mac.keeper.read() != nil)
  }

  @Test func anAccountThatCannotBeOpenedSignsNobodyIn() async throws {
    let desk = try mac.desk()
    await desk.open()
    mac.server.refuse("bootstrap_teacher", 500, "{}")
    desk.steps.email = "t@example.ca"
    await desk.steps.signIn(StandInServer.password)
    #expect(desk.phase == .signIn)
    #expect(desk.steps.problem?.contains("couldn't open your account") == true)
    #expect(desk.account.state == .signedOut)
  }

  @Test func demoModeIsKeptApartAndGoesWhenLeft() async throws {
    let desk = try mac.desk()
    await desk.open()
    await desk.startDemo()
    #expect(desk.phase == .open && desk.isDemo && desk.teacherName == nil)
    #expect(!mac.kept.contains { $0.hasPrefix("gb-demo") })
    let sample = desk.classId

    let again = try mac.desk()
    await again.open()
    #expect(again.isDemo && again.classId == sample)
    await again.leave(for: .signUp)
    #expect(again.phase == .signIn && again.steps.card == .signUp)
    #expect(!(0..<mac.demo.count).contains { mac.demo.key(at: $0)?.hasPrefix("gb-demo") == true })
  }

  /// The first Mac app had one store, and Demo Mode in it.
  @Test func aSampleClassInTheTeachersStoreNeverShowsAsTheirs() async throws {
    let first = Desk(
      account: Account(
        keeper: mac.keeper, defaults: mac.defaults, server: mac.server.connection, line: mac.server.line),
      store: mac.demo,
      demo: mac.store, resources: try #require(Bundle(path: OneMac.pack.path)), connection: mac.internet.heard())
    await first.open()
    await first.startDemo()
    let sample = try #require(first.classId)
    #expect(mac.kept.contains { $0.hasPrefix("gb-demo") })
    mac.keeper.write(mac.server.session())
    let desk = try mac.desk()
    await desk.open()
    #expect(desk.phase == .open && !desk.isDemo)
    #expect(desk.classId != sample)
  }

  @Test func withNoInternetAndNothingSavedItSaysSoAndCanSignOut() async throws {
    mac.keeper.write(mac.server.session())
    mac.goOffline()
    let desk = try mac.desk()
    await desk.open()
    #expect(desk.phase == .failed)
    #expect(desk.classes.isEmpty)  // never the sample class
    mac.goOffline(false)
    await desk.open()
    #expect(desk.phase == .open)
  }

  /// One mark that the server has not had.
  private func markOne(_ desk: Desk) async throws {
    // The note that the class was opened goes on its own: sent now, so the mark is all that waits.
    try await until { mac.server.count("note_course_opened") == 1 }
    mac.goOffline()
    let classId = try #require(desk.classId)
    let student = try #require(try await desk.door.readStudents(classId, order: .lastName).first)
    let piece = try #require(try await desk.door.readAssessments(classId).first)
    let cell = Door.Cell(classId: classId, studentId: student.id, assessmentId: piece.id)
    let row = try #require(piece.rows.first).id
    #expect(try await desk.door.setLevel(cell, rowId: row, level: Door.Level(level: 2, plusMinus: 1)).saved)
  }
}

/// More lines of docs/plans/settings-parity.md.
extension SignInTests {
  // C9: Check Your Inbox can send the email again, once a minute, and leads back to both forms.
  // C16: the sign-in page links to the Privacy Policy.
  @Test func checkYourInboxLeadsBackAndThePrivacyPolicyIsThere() async throws {
    let desk = try mac.desk()
    await desk.open()
    var opened: URL?
    let page = SpokenWindow(
      DeskWindow(desk: desk).environment(
        \.openURL,
        OpenURLAction { url in
          opened = url
          return .handled
        }))
    defer { page.close() }
    try await until { page.canPress("Privacy Policy") }
    try page.press("Privacy Policy")
    try await until { opened?.absoluteString == "https://fullvision.ca/privacy.html" }

    desk.steps.email = "t@example.ca"
    desk.steps.show(.inbox)
    try await until { page.canPress("Resend Email") }
    try page.press("Resend Email")
    try await until { mac.server.count("resend") == 1 && page.words.contains { $0.hasPrefix("Resend Email (") } }
    #expect(!page.canPress("Resend Email"))
    for (name, card) in [("Use a Different Email", SignInSteps.Card.signUp), ("Back to Sign In", .signIn)] {
      desk.steps.show(.inbox)
      try await until { page.canPress(name) }
      try page.press(name)
      try await until { desk.steps.card == card }
    }
    #expect(desk.steps.email == "t@example.ca")
  }

  // B8: a teacher away for a month is still signed in: the token that ran out is changed for a new one.
  @Test func beingIdleSignsNobodyOut() async throws {
    let old = mac.server.session(seconds: -30 * 86_400)
    mac.keeper.write(old)
    let desk = try mac.desk()
    await desk.open()
    #expect(desk.phase == .open && desk.teacherName == "Ms. Test")
    #expect(mac.keeper.read().map { $0.accessToken != old.accessToken } == true)
  }

  // H3: a teacher with no classes is offered Demo Mode, which says what it does and how to come back, and asks first.
  @Test func aTeacherWithNoClassesIsOfferedDemoMode() async throws {
    mac.server.answer("list_teacher_courses", [Any]())
    let desk = try await mac.signedIn()
    let page = SpokenWindow(DeskWindow(desk: desk))
    defer { page.close() }
    try await until { page.canPress("Open Demo Mode…") }
    try page.press("Open Demo Mode…")
    try await until { page.words.contains { $0.contains("choose Sign Out in the account menu, then sign in.") } }
    #expect(!desk.isDemo)
    try page.press("Open Demo Mode")
    try await until { desk.isDemo && desk.phase == .open && desk.classId != nil }
    #expect(mac.keeper.read() == nil)
  }
}
