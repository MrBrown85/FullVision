import AppKit
import SwiftUI
import TeacherDesk
import TeacherKit

/// The teacher's app on a Mac. Its screens are TeacherDesk, which the iPad app will show too.
@main
struct TeacherMac: App {
  @NSApplicationDelegateAdaptor private var quitting: Quitting
  @State private var desk: Desk

  init() {
    DeskReports.start()
    Self.leaveToTheOneOpen()
    // One that can't be opened, as on a full disk, still lets the teacher work, until the app is closed.
    let store = Store(url: Store.url) ?? Store(url: .temporaryDirectory.appending(path: "store.sqlite"))!
    let demo = Store(url: Store.demo) ?? Store(url: .temporaryDirectory.appending(path: "Demo/store.sqlite"))!
    // Nothing the server says is kept in a cache on the disk.
    let account = Account(server: URLSession(configuration: .ephemeral))
    let desk = Desk(account: account, store: store, demo: demo)
    _desk = State(initialValue: desk)
    quitting.desk = desk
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
    Settings { DeskSettings(desk: desk) }
  }
}

/// Quitting waits for what the teacher has not finished to be saved, but three seconds at most.
final class Quitting: NSObject, NSApplicationDelegate {
  var desk: Desk?

  func applicationShouldTerminate(_ app: NSApplication) -> NSApplication.TerminateReply {
    guard let desk else { return .terminateNow }
    if desk.asksToQuit {
      // Files waiting on Add Work and words not saved are asked about first, for as long as it takes.
      Task { if await desk.mayQuit() { app.terminate(nil) } }
      return .terminateCancel
    }
    Task {
      await desk.quit()
      app.reply(toApplicationShouldTerminate: true)
    }
    // A timer, since a task can't run if the app was told to quit from inside one.
    let limit = Timer(timeInterval: 3, repeats: false) { _ in
      MainActor.assumeIsolated { NSApp.reply(toApplicationShouldTerminate: true) }
    }
    RunLoop.main.add(limit, forMode: .common)
    return .terminateLater
  }
}
