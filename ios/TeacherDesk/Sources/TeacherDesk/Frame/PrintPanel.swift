#if os(macOS)
import AppKit
import SwiftUI

/// Prints through the Mac's own print window, over the window given. Answers false for Cancel.
struct PrintPanel {
  var run: @MainActor (NSPrintOperation, NSWindow) async -> Bool = { await Printing().run($0, over: $1) }
}

/// AppKit tells an object, by selector, once a job is on its way or given up.
@MainActor
private final class Printing: NSObject {
  private var done: CheckedContinuation<Bool, Never>?

  func run(_ job: NSPrintOperation, over window: NSWindow) async -> Bool {
    await withCheckedContinuation {
      done = $0
      job.runModal(for: window, delegate: self, didRun: #selector(ran), contextInfo: nil)
    }
  }

  /// A web view's job runs on a thread of its own, and tells from there.
  @objc private nonisolated func ran(_ job: NSPrintOperation, isSent: Bool, context: UnsafeMutableRawPointer?) {
    Task { @MainActor in done?.resume(returning: isSent) }
  }
}

extension EnvironmentValues {
  @Entry var printPanel = PrintPanel()
}
#endif
