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

  /// What it says with the Student Page off, with none posted, and when they didn't load.
  @Test(.enabled(if: folder != nil), arguments: [NSAppearance.Name.aqua, .darkAqua])
  func takesBulletinsWithNothingToShow(_ look: NSAppearance.Name) async throws {
    let mac = try OneMac()
    mac.server.refuse("list_bulletins", 500, #"{"message":"Failed to fetch"}"#)
    let page = PageInWindow(try await mac.signedIn(), at: .page(.bulletins), look: look)
    defer { page.close() }
    try await page.shows(Shared.tryAgain)
    try take(page.spoken.window, "bulletins-failed-\(look.rawValue)")
    mac.bulletins([], isPageOn: false)
    mac.server.allow("list_bulletins")
    try page.spoken.press(Shared.tryAgain)
    try await page.shows(Rules.BulletinsLabels.pageOff)
    try take(page.spoken.window, "bulletins-off-\(look.rawValue)")
  }
}
