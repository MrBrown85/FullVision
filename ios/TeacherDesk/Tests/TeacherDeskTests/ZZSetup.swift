import AppKit
import SwiftUI
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Temporary: which of the system's menus is found under Print Reports' Setup in a narrow window.
@MainActor @Suite(.inTime)
struct ZZSetup {
  @Test func zzSetup() async throws {
    let desk = try await PageInWindow.demoDesk(try OneMac())
    desk.isPrintingReports = true
    let page = PageInWindow(desk, at: .page(.reporting), look: .aqua, size: NSSize(width: 1000, height: 900))
    defer { page.close() }
    let window = page.spoken.window
    try await until { window.contentView?.all(NSPopUpButton.self).isEmpty == false }
    try await Task.sleep(for: .seconds(8))
    say(window, "before")
    try page.spoken.press(Rules.PrintReportsLabels.parts)
    try await Task.sleep(for: .seconds(2))
    say(window, "open")
    let view = try #require(window.contentView)
    let picture = try #require(view.bitmapImageRepForCachingDisplay(in: view.bounds))
    view.cacheDisplay(in: view.bounds, to: picture)
    let png = try #require(picture.representation(using: .png, properties: [:]))
    try png.write(to: URL(filePath: "/private/tmp/claude-504/s/306435088245/scratchpad/zz-setup.png"))
  }

  private func say(_ window: NSWindow, _ when: String) {
    let all = window.contentView?.all(NSPopUpButton.self) ?? []
    let place = { (view: NSView) in view.convert(view.bounds, to: nil) }
    for one in all { print("ZZ", when, "menu '\(one.title)' clear \(one.isTransparent) at \(place(one))") }
    for pad in window.contentView?.all(NSView.self).filter({ "\(type(of: $0))" == "Pad" }) ?? [] {
      let own = place(pad).insetBy(dx: -1, dy: -1)
      let under = all.filter { own.contains(NSPoint(x: place($0).midX, y: place($0).midY)) }.map(\.title)
      print("ZZ", when, "pad \(own) over \(under)")
    }
  }
}
