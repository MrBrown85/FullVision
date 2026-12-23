import AppKit
import SwiftUI
import TeacherDesk
import TeacherKit

/// The teacher's app on a Mac. Its screens are TeacherDesk, which the iPad app will show too.
@main
struct TeacherMac: App {
  @State private var desk: Desk

  init() {
    DeskReports.start()
    Self.leaveToTheOneOpen()
    // One that can't be opened, as on a full disk, still lets the teacher work, until the app is closed.
    let store = Store(url: Store.url) ?? Store(url: .temporaryDirectory.appending(path: "store.sqlite"))!
    let demo = Store(url: Store.demo) ?? Store(url: .temporaryDirectory.appending(path: "Demo/store.sqlite"))!
    // Nothing the server says is kept in a cache on the disk.
    let account = Account(server: URLSession(configuration: .ephemeral))
    _desk = State(initialValue: Desk(account: account, store: store, demo: demo))
  }

  /// Two copies at once, as from Downloads and Applications, would save over each other: this one shows the other and quits.
  private static func leaveToTheOneOpen() {
    let copies = NSRunningApplication.runningApplications(withBundleIdentifier: Bundle.main.bundleIdentifier ?? "")
    guard let other = copies.first(where: { $0 != .current && !$0.isTerminated }) else { return }
    other.activate()
    exit(0)
  }

  var body: some Scene {
    Window("FullVision", id: "main") { DeskWindow(desk: desk) }
      .defaultSize(width: 1440, height: 900)
      .commands { DeskCommands(desk: desk) }
  }
}
