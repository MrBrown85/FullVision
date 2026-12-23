import AppKit
import SwiftUI
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

extension GradebookPictures {
  /// Settings by day and by night: as it opens, with an email waiting, each sheet, a refusal, and in Demo Mode.
  @Test(.enabled(if: folder != nil), arguments: [NSAppearance.Name.aqua, .darkAqua])
  func takesSettings(_ look: NSAppearance.Name) async throws {
    let mac = try OneMac()
    let desk = try await mac.signedIn()
    try await take(DeskSettings(desk: desk), look, "settings")
    for what in Rules.Changing.allCases {
      let change = AccountChange(what, for: try await desk.door.readAccount())
      try await take(ChangeSheet(change: change, desk: desk) {}, look, "change-\(what.rawValue)")
      guard what != .name else { continue }
      change.typed = Rules.Typed(
        name: "", email: "new@school.ca", current: "wrong", next: "longer-1", again: "longer-1")
      _ = await change.make(desk)
      try await take(ChangeSheet(change: change, desk: desk) {}, look, "change-\(what.rawValue)-refused")
      change.typed.current = StandInServer.password
      if what == .email { #expect(await change.make(desk)) }
      try await take(DeskSettings(desk: desk), look, "settings-waiting")
    }
    let demo = try OneMac().desk()
    await demo.open()
    await demo.startDemo()
    try await take(DeskSettings(desk: demo), look, "settings-demo")
  }

  /// The line over the page while all their data is gathered.
  @Test(.enabled(if: folder != nil), arguments: [NSAppearance.Name.aqua, .darkAqua])
  func takesMakingAllMyData(_ look: NSAppearance.Name) async throws {
    let mac = try OneMac()
    let one = try OneClassChanged()
    one.serve(mac, others: [one.another(2, "Science 9")])
    let desk = try await mac.signedIn()
    mac.server.hold("get_class_bundle")
    let making = Task { try await desk.door.makeAllMyData() }
    try await take(DeskWindow(desk: desk).frame(width: 1100, height: 700), look, "making")
    mac.server.letGo("get_class_bundle")
    #expect(try await making.value != nil)
  }

  private func take(_ view: some View, _ look: NSAppearance.Name, _ name: String) async throws {
    let window = NSWindow(
      contentRect: NSRect(x: -9000, y: 0, width: 500, height: 500), styleMask: .borderless, backing: .buffered,
      defer: false)
    defer { window.close() }
    window.isReleasedWhenClosed = false
    window.appearance = NSAppearance(named: look)
    window.contentViewController = NSHostingController(rootView: view)
    window.orderBack(nil)
    try await Task.sleep(for: .milliseconds(600))
    try take(window, "\(name)-\(look.rawValue)")
  }
}
