import AppKit
import SwiftUI
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The sign-in runs out while a note is half typed (docs/plans/observations-bulletins-parity.md, C11).
@MainActor
struct ExpiredSessionTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  private static let words = "Asked for help with graphing"

  /// A note half typed in Add Observation or in the box on Observations, and then the server ends the session.
  private func ended(on place: Place) async throws -> PageInWindow {
    let desk = try await mac.signedIn()
    let page = PageInWindow(desk, at: place)
    if place != .page(.observations) { desk.observe() }
    try await until { desk.writing != nil }
    desk.writing?.typed(Self.words, caret: Self.words.utf16.count, isPlain: true)
    mac.server.refuse("token", 400, #"{"error_code":"refresh_token_not_found","msg":"Invalid Refresh Token"}"#)
    _ = await desk.account.refresh()
    try await until { desk.expired != nil }
    try await page.shows("Session Expired")
    return page
  }

  @Test(
    "The password is asked for over the page, and the note is still there after it",
    arguments: [Place.page(.observations), .page(.bulletins)])
  func signsInOverThePage(_ place: Place) async throws {
    let page = try await ended(on: place)
    defer { page.close() }
    let desk = page.desk
    let expired = try #require(desk.expired)
    expired.password = "wrong"
    await expired.signIn(desk)
    try await page.shows("Invalid login credentials")
    #expect(desk.phase == .open && desk.expired != nil)
    mac.server.allow("token")
    expired.password = StandInServer.password
    await expired.signIn(desk)
    #expect(desk.phase == .open && desk.place == place && desk.expired == nil && !desk.account.hasEnded)
    #expect(desk.writing?.draft.text == Self.words)
  }

  @Test("Not now goes to the sign-in screen with Copy Draft, and the note waits for the same teacher")
  func notNowOffersTheDraft() async throws {
    let page = try await ended(on: .page(.observations))
    defer { page.close() }
    let desk = page.desk
    try page.spoken.press("Not now")
    try await until { desk.phase == .signIn }
    try await page.shows("Session expired. Copy your draft before it is lost.")
    #expect(page.spoken.canPress("Copy Draft") && desk.steps.draft == Self.words)
    mac.server.allow("token")
    await desk.steps.signIn(StandInServer.password)
    #expect(desk.phase == .open)
    try await until { desk.writing?.draft.text == Self.words }
  }
}
