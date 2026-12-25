import AppKit
import SwiftUI
import TeacherDesk
import TeacherKit

/// The teacher's app on a Mac. Its screens are TeacherDesk, which the iPad app will show too.
@main
struct TeacherMac: App {
  @NSApplicationDelegateAdaptor private var quitting: Quitting
  @State private var opened: Opened

  init() {
    Self.leaveToTheOneOpen()
    DeskStart.readTypeface()
    let opened = Opened()
    _opened = State(initialValue: opened)
    quitting.opened = opened
  }

  /// Two copies at once, as from Downloads and Applications, would save over each other: this one shows the other and quits.
  private static func leaveToTheOneOpen() {
    let copies = NSRunningApplication.runningApplications(withBundleIdentifier: Bundle.main.bundleIdentifier ?? "")
    guard let other = copies.first(where: { $0 != .current && !$0.isTerminated }) else { return }
    other.activate()
    exit(0)
  }

  var body: some Scene {
    Window("FullVision", id: "main") {
      if let desk = opened.desk { DeskWindow(desk: desk) } else { StoreShut(tryAgain: opened.open) }
    }
    .defaultSize(width: 1440, height: 900)
    .commands { if let desk = opened.desk { DeskCommands(desk: desk) } }
    Settings { if let desk = opened.desk { DeskSettings(desk: desk) } }
  }
}

/// The desk, once what is kept on this Mac could be opened. Until then nothing is written: work saved in a store anywhere
/// else would not be read again.
@MainActor @Observable
final class Opened {
  private(set) var desk: Desk?

  init() { open() }

  func open() {
    guard desk == nil, let store = Store(url: Store.url), let demo = Store(url: Store.demo) else { return }
    DeskReports.start()
    // Nothing the server says is kept in a cache on the disk.
    desk = Desk(account: Account(server: URLSession(configuration: .ephemeral)), store: store, demo: demo)
  }
}

/// Quitting waits for what the teacher has not finished to be kept on this Mac, for as long as more of it is each three
/// seconds.
final class Quitting: NSObject, NSApplicationDelegate {
  var opened: Opened?

  func applicationShouldTerminate(_ app: NSApplication) -> NSApplication.TerminateReply {
    if DeskStart.holdsQuit { return .terminateCancel }
    guard let desk = opened?.desk else { return .terminateNow }
    if desk.asksToQuit {
      // Files waiting on Add Work and words not saved are asked about first, for as long as it takes.
      // From the run loop, not from inside the task: nothing could be saved while that waited.
      Task { if await desk.mayQuit() { RunLoop.main.perform { MainActor.assumeIsolated { NSApp.terminate(nil) } } } }
      return .terminateCancel
    }
    Task {
      await desk.quit()
      app.reply(toApplicationShouldTerminate: true)
    }
    // A timer, since a task can't run if the app was told to quit from inside one. Three seconds at the least.
    let asked = ContinuousClock.now
    let limit = Timer(timeInterval: 0.25, repeats: true) { _ in
      MainActor.assumeIsolated {
        guard asked.duration(to: .now) > .seconds(3), desk.hasStoppedKeeping else { return }
        NSApp.reply(toApplicationShouldTerminate: true)
      }
    }
    RunLoop.main.add(limit, forMode: .common)
    return .terminateLater
  }
}
