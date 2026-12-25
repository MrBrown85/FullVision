import AppKit

/// The second press of a double click counts for nothing on a button that puts a grade on and takes it off again: a level,
/// its − or +, and Complete or Incomplete (docs/decisions/2026-12-24-a-double-click-counts-once.md). The web's is
/// ui/isRepeatPress.ts, which asks the browser. Here macOS says what a double click is, by the time and the place the Mac
/// is set to. The Grader has more to refuse, and does it itself (Grader/GraderKeys.swift).
@MainActor
enum RepeatPress {
  private static var watching: Any?
  /// Whether what is pressed now is that second press.
  private(set) static var isNow = false
  /// A key or a scroll since the last press can have brought another student's button to the same place.
  private static var hasMoved = false

  static func start() {
    guard watching == nil else { return }
    watching = NSEvent.addLocalMonitorForEvents(matching: [.leftMouseDown, .leftMouseUp, .keyDown, .scrollWheel]) {
      event in
      MainActor.assumeIsolated { heard(event) }
      return event
    }
  }

  private static func heard(_ event: NSEvent) {
    switch event.type {
    case .leftMouseDown: (isNow, hasMoved) = (event.clickCount > 1 && !hasMoved, false)
    // The button acts as the mouse comes up. After that it says nothing of the next press, which can be VoiceOver's.
    case .leftMouseUp: DispatchQueue.main.async { isNow = false }
    default: (isNow, hasMoved) = (false, true)
    }
  }
}
