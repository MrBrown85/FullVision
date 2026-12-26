import AppKit
import SwiftUI

/// The pages a name in the student list answers to, each put here as it comes on screen. Reporting's are in `ReportsKept`.
/// Not the window's focused values: another window in front, or a box, has none, and a name then opened the Student page.
@MainActor @Observable
final class ListBeside {
  weak var assignments: AssignmentsModel?
  weak var observations: ObservationsModel?
}

extension NSEvent {
  /// The list the mouse is on, and its row there.
  @MainActor var listRow: (list: NSTableView, row: Int)? {
    var view = window?.contentView?.hitTest(locationInWindow)
    while let at = view, !(at is NSTableView) { view = at.superview }
    guard let list = view as? NSTableView else { return nil }
    let row = list.row(at: list.convert(locationInWindow, from: nil))
    return row < 0 ? nil : (list, row)
  }
  /// That row, if a click is what this is.
  @MainActor var pressedRow: Int? { [.leftMouseDown, .leftMouseUp].contains(type) ? listRow?.row : nil }
}

/// Behind a list: tells of a press on the row chosen already, of which the list says nothing. A tap gesture on each row
/// would tell of it too, but keeps some presses from the list, which then chooses nobody.
struct PressedAgain: NSViewRepresentable {
  let pressed: (Int) -> Void

  func makeNSView(context: Context) -> Hearing { Hearing() }
  func updateNSView(_ view: Hearing, context: Context) { view.pressed = pressed }

  final class Hearing: NSView {
    var pressed: (Int) -> Void = { _ in }
    private var watching: Any?

    override func viewDidMoveToWindow() {
      super.viewDidMoveToWindow()
      if let watching { NSEvent.removeMonitor(watching) }
      watching = nil
      guard window != nil else { return }
      watching = NSEvent.addLocalMonitorForEvents(matching: .leftMouseDown) { [weak self] event in
        MainActor.assumeIsolated { self?.heard(event) }
        return event
      }
    }

    private func heard(_ event: NSEvent) {
      guard event.window === window, bounds.contains(convert(event.locationInWindow, from: nil)),
        !event.modifierFlags.contains(.command), let (list, row) = event.listRow, list.selectedRowIndexes == [row]
      else { return }
      // Once the list has had the press.
      DispatchQueue.main.async { [weak self] in self?.pressed(row) }
    }
  }
}
