import Foundation

/// Keeps the tests running when AppKit stops the main run loop. A button pressed through AppKit's own click (an alert's,
/// or a checkbox by Space) can stop it, and Swift ends the process once it stops: the run then looked passed, with most
/// of its tests never run (Dec 24 2026). So the tests run in a loop that starts again.
@MainActor
enum MainLoop {
  static let kept: Void = {
    CFRunLoopPerformBlock(CFRunLoopGetMain(), CFRunLoopMode.commonModes.rawValue) {
      while true { autoreleasepool { _ = CFRunLoopRunInMode(.defaultMode, 1, false) } }
    }
    CFRunLoopWakeUp(CFRunLoopGetMain())
  }()
}
