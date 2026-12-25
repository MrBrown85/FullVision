import AppKit
import SwiftUI

/// Keeps what is typed while the keyboard is on its way from one box to the next, and types it there once it is, or
/// nowhere when it doesn't go: letters lost or left behind would name another student, or name one wrongly.
@MainActor
final class KeysOnTheWay {
  weak var window: NSWindow?
  private var held: [NSEvent] = []
  private var watching: Any?
  /// The box the keyboard is leaving.
  private weak var left: AnyObject?
  /// Counts each time it leaves one, so an old wait gives up.
  private var turn = 0

  private var editor: NSTextView? { window?.firstResponder as? NSTextView }
  /// The keyboard has gone from the box it was leaving to another.
  var hasMoved: Bool { editor?.delegate.map { $0 !== left } ?? false }
  /// The box it is in has nothing in it.
  var isInEmptyBox: Bool { editor?.string.isEmpty ?? false }

  /// What is in the box is being saved, and the keyboard goes on after it.
  func leave() {
    (left, turn) = (editor?.delegate, turn + 1)
    guard watching == nil else { return }
    watching = NSEvent.addLocalMonitorForEvents(matching: [.keyDown, .leftMouseDown]) { [weak self] event in
      MainActor.assumeIsolated { self?.holds(event) == true } ? nil : event
    }
  }

  private func holds(_ event: NSEvent) -> Bool {
    guard event.window === window else { return false }
    // A click puts the keyboard where the pointer is instead.
    if event.type == .leftMouseDown {
      stay()
      return false
    }
    guard event.modifierFlags.isDisjoint(with: [.command, .control]) else { return false }
    held.append(event)
    return true
  }

  /// It goes nowhere: what was in the box isn't taken, or there is no other. What was typed for the next is dropped.
  func stay() {
    (held, left, turn) = ([], nil, turn + 1)
    if let watching { NSEvent.removeMonitor(watching) }
    watching = nil
  }

  /// `sends` it there, and again until it `isThere`.
  func go(_ sends: @escaping () -> Void, isThere: @escaping () -> Bool) {
    if watching == nil { leave() }
    let mine = turn
    sends()
    Task {
      let start = ContinuousClock.now
      while mine == turn, !isThere() {
        guard start.duration(to: .now) < .seconds(2) else { return stay() }
        sends()
        try? await Task.sleep(for: .milliseconds(10))
      }
      while mine == turn, !held.isEmpty {
        window?.sendEvent(held.removeFirst())
        try? await Task.sleep(for: .milliseconds(1))
      }
      if mine == turn { stay() }
    }
  }
}
