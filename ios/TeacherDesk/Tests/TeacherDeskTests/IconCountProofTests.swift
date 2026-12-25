import AppKit
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The App Icon Count on the Mac: line I5 of docs/plans/settings-parity.md. The rule it counts by is the
/// web's (tests/app-badge.test.js).
@MainActor @Suite(.inTime)
struct IconCountProofTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  /// The number on the Dock icon, which macOS allows.
  @MainActor private final class Dock {
    var number = 0
    var icon: DockIcon { DockIcon(show: { self.number = $0 }, allow: { true }) }
  }

  // It is kept on this Mac: on when the app opens again. I5: signing out clears the number, and the switch.
  @Test func itIsKeptUntilSigningOut() async throws {
    let first = try mac.desk()
    await first.open()
    await first.startDemo()
    first.dock = Dock().icon
    await first.turnIconCount(true)
    await first.door.engine.stop()

    let dock = Dock()
    let again = try mac.desk()
    again.dock = dock.icon
    await again.open()
    try await until { dock.number > 0 }
    await again.leave()
    #expect(dock.number == 0 && !again.isIconCounted)
    #expect(mac.demo.get("fv-app-badge") == nil)
  }

  private func item(_ page: SpokenWindow) async throws -> NSMenuItem {
    try await #require(page.accountMenu().item(withTitle: "App Icon Count"))
  }
}
