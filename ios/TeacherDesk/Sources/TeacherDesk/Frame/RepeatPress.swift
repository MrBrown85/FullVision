import AppKit

/// The second press of a double click counts for nothing on a button that puts a grade on and takes it off again: a level,
/// its − or +, and Complete or Incomplete (docs/decisions/2026-12-24-a-double-click-counts-once.md). The web's is
/// ui/isRepeatPress.ts, which asks the browser. Here macOS says what a double click is, by the time and the place the Mac
/// is set to. The Grader has more to refuse, and does it itself (Grader/GraderKeys.swift).
@MainActor
enum RepeatPress {
  private static var watching: Any?
  private static var isRepeat = false
  /// A key or a scroll since the last press can have brought another student's button to the same place.
  private static var hasMoved = false
  /// Each press has a number, so that what follows one says nothing of the next: on a Mac that stood still, both wait.
  private static var presses = 0
  private static var wentDown: TimeInterval = 0
  private static var window = 0
  private static var hasComeUp = true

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
    case .leftMouseDown:
      (isRepeat, hasMoved, hasComeUp) = (event.clickCount > 1 && !hasMoved, false, false)
      (presses, wentDown, window) = (presses + 1, event.timestamp, event.windowNumber)
    case .leftMouseUp:
      // The button acts as the mouse comes up. After that it says nothing of the next press, which can be VoiceOver's.
      hasComeUp = true
      DispatchQueue.main.async { [press = presses] in if press == presses { isOver() } }
    default: if event.windowNumber == window { (isRepeat, hasMoved) = (false, true) }
    }
  }

  static func isOver() { isRepeat = false }

  /// Whether what is pressed now is that second press. A text box, or a control of AppKit's, follows the mouse by itself,
  /// and its coming up is never heard here. So half a second after such a press, with the mouse up, it is over.
  static var isNow: Bool {
    let isDown = NSEvent.pressedMouseButtons & 1 != 0
    return isRepeat && (hasComeUp || isDown || ProcessInfo.processInfo.systemUptime - wentDown < 0.5)
  }
}
