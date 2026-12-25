import AppKit

/// The second press of a double click counts for nothing on a button that puts a grade on and takes it off again: a level,
/// its − or +, and Complete or Incomplete (docs/decisions/2026-12-24-a-double-click-counts-once.md). The web's is
/// ui/isRepeatPress.ts, which asks the browser. Here macOS says what a double click is, by the time and the place the Mac
/// is set to. The Grader has more to refuse, and does it itself (Grader/GraderKeys.swift).
@MainActor
enum RepeatPress {
  private static var watching: Any?
  private static var last: (isRepeat: Bool, at: TimeInterval) = (false, 0)
  /// A key or a scroll since the last press can have brought another student's button to the same place.
  private static var hasMoved = false

  static func start() {
    guard watching == nil else { return }
    watching = NSEvent.addLocalMonitorForEvents(matching: [.leftMouseDown, .keyDown, .scrollWheel]) { event in
      MainActor.assumeIsolated { heard(event) }
      return event
    }
  }

  private static func heard(_ event: NSEvent) {
    guard event.type == .leftMouseDown else { return (last, hasMoved) = ((false, 0), true) }
    (last, hasMoved) = ((event.clickCount > 1 && !hasMoved, event.timestamp), false)
  }

  /// Whether what is pressed now is that second press. VoiceOver presses with no mouse, so an old one says nothing.
  static var isNow: Bool { last.isRepeat && ProcessInfo.processInfo.systemUptime - last.at < 1 }
}
