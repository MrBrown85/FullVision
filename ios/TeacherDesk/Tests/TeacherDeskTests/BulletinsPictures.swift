import AppKit
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

extension GradebookPictures {
  /// Bulletins by day and by night, wide and as narrow as the window goes, to lay beside the web's.
  @Test(.enabled(if: folder != nil), arguments: [NSAppearance.Name.aqua, .darkAqua], [1440.0, 800])
  func takesBulletins(_ look: NSAppearance.Name, _ width: Double) async throws {
    let desk = try await PageInWindow.demoDesk(OneMac())
    let page = PageInWindow(desk, at: .page(.bulletins), look: look, size: NSSize(width: width, height: 900))
    defer { page.close() }
    try await page.shows("Lab safety form")
    try take(page.spoken.window, "bulletins-\(Int(width))-\(look.rawValue)")
  }

  /// The box open to write one, and Observations with its list: both to lay beside the web's.
  @Test(.enabled(if: folder != nil)) func takesWritingAndObservations() async throws {
    let desk = try await PageInWindow.demoDesk(OneMac())
    let page = PageInWindow(desk, at: .page(.bulletins), size: NSSize(width: 1440, height: 900))
    defer { page.close() }
    try await page.shows("Lab safety form")
    desk.openBulletins(.write)
    try await until { page.spoken.canPress(Rules.BulletinsLabels.cancel) }
    try await Task.sleep(for: .milliseconds(600))
    try take(page.spoken.window, "bulletins-writing-light")
    desk.place = .page(.observations)
    try await page.shows("lab skills check")
    try await Task.sleep(for: .milliseconds(600))
    try take(page.spoken.window, "observations-page-light")
  }

  /// What it says when they didn't load, with none posted, and with the Student Page off.
  @Test(.enabled(if: folder != nil), arguments: [NSAppearance.Name.aqua, .darkAqua])
  func takesBulletinsWithNothingToShow(_ look: NSAppearance.Name) async throws {
    let mac = try OneMac()
    mac.server.refuse("list_bulletins", 500, #"{"message":"Failed to fetch"}"#)
    let page = PageInWindow(try await mac.signedIn(), at: .page(.bulletins), look: look)
    defer { page.close() }
    try await page.shows(Shared.tryAgain)
    try take(page.spoken.window, "bulletins-failed-\(look.rawValue)")
    mac.bulletins([])
    mac.server.allow("list_bulletins")
    try page.spoken.press(Shared.tryAgain)
    try await until { try await page.bulletinsRules().state == .here }
    let none = try #require(try await page.bulletinsRules().feed.empty)
    try await page.shows(none.title)
    try take(page.spoken.window, "bulletins-none-\(look.rawValue)")
    mac.bulletins([], isPageOn: false)
    try await page.desk.door.refreshBulletins(#require(page.desk.classId))
    try await page.shows(Rules.BulletinsLabels.pageOff)
    try take(page.spoken.window, "bulletins-off-\(look.rawValue)")
  }
}
