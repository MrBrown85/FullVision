import AppKit
import SwiftUI
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

extension GradebookPictures {
  /// Settings by day and by night: as it opens, refused, with an email waiting, and in Demo Mode.
  @Test(.enabled(if: folder != nil), arguments: [NSAppearance.Name.aqua, .darkAqua])
  func takesSettings(_ look: NSAppearance.Name) async throws {
    let mac = try OneMac()
    let desk = try await mac.signedIn()
    func all(_ name: String, _ changes: [AccountChange], waiting: String = "") async throws {
      let forms = VStack(spacing: Look.space4) {
        ForEach(changes) { ChangeForm(desk: desk, waiting: $0.what == .email ? waiting : "", change: $0) }
      }
      try await take(forms.padding(Look.space4).frame(width: 520).background(Look.bg), look, name)
    }
    try await take(DeskSettings(desk: desk), look, "settings")
    let account = try await desk.door.readAccount()
    let changes = [Rules.Changing.email, .password].map { AccountChange($0, for: account) }
    for change in changes {
      change.typed = Rules.Typed(
        name: "", email: "new@school.ca", current: "wrong", next: "longer-1", again: "longer-1")
      _ = await change.make(desk)
    }
    try await all("settings-refused", changes)
    changes[0].typed.current = StandInServer.password
    #expect(await changes[0].make(desk))
    try await all("settings-waiting", changes, waiting: "new@school.ca")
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

  /// Report a Problem: as it opens, typed in, and sent, or in Demo Mode.
  @Test(.enabled(if: folder != nil), arguments: [NSAppearance.Name.aqua, .darkAqua], [true, false])
  func takesReport(_ look: NSAppearance.Name, isDemo: Bool) async throws {
    let mac = try OneMac()
    let desk = isDemo ? try mac.desk() : try await mac.signedIn()
    await desk.open()
    if isDemo { await desk.startDemo() }
    let page = SpokenWindow(DeskWindow(desk: desk), look: look)
    defer { page.close() }
    desk.isReporting = true
    try await until { page.words.contains { $0.hasPrefix("Page: ") } }
    func take(_ name: String) throws { try self.take(page.front, "report-\(name)-\(look.rawValue)") }
    try take(isDemo ? "demo" : "empty")
    guard !isDemo else { return }
    let box = try #require(page.front.contentView?.all(NSTextView.self).first)
    box.insertText("Print Grades comes out blank for Block B.", replacementRange: box.selectedRange())
    try await until { page.canPress(Rules.ReportLabels.send) }
    try take("typed")
    try page.press(Rules.ReportLabels.send)
    try await until { page.canPress(Rules.ReportLabels.done) }
    try take("sent")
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
    if name == "settings" { window.setContentSize(NSSize(width: 520, height: 1200)) }
    try await Task.sleep(for: .milliseconds(600))
    try take(window, "\(name)-\(look.rawValue)")
  }
}
