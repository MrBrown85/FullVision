import AppKit
import SwiftUI

/// A box among many, drawn only as words until it is wanted. The control itself is a view of AppKit's, and a page with a
/// hundred and fifty of them takes seconds to open. It is made as the pointer comes over it, as the keyboard gets to it,
/// and always while VoiceOver is on, and goes again a moment after it is left.
struct LiveCell<Rest: View, Live: View>: View {
  let name: String
  let value: String
  /// Typed in, so Tab stops here whatever the Mac's own keyboard setting is.
  var isTyped = false
  @ViewBuilder let live: Live
  @ViewBuilder let rest: Rest

  @State private var isLive = false
  @State private var isOver = false
  /// Got to by the keyboard, so the control has it as soon as it is made.
  @State private var isReached = false
  @FocusState private var isIn: Bool
  @FocusState private var isAt: Bool
  @Environment(\.accessibilityVoiceOverEnabled) private var hasVoiceOver

  var body: some View {
    ZStack(alignment: .leading) {
      if isLive || hasVoiceOver {
        live
          .focused($isIn)
          .onAppear {
            guard isReached else { return }
            isReached = false
            // Its own box is there to take the keyboard only after this.
            DispatchQueue.main.async { isIn = true }
          }
      } else {
        rest
          .contentShape(.rect)
          .focusable(true, interactions: isTyped ? .edit : .activate)
          .focused($isAt)
          .onChange(of: isAt) { if isAt { reach() } }
          .onTapGesture(perform: pressAgain)
          .accessibilityElement(children: .ignore)
          .accessibilityLabel(name)
          .accessibilityValue(value)
          .accessibilityAddTraits(.isButton)
          .accessibilityAction(.default, reach)
      }
    }
    .onHover {
      isOver = $0
      if $0 { isLive = true }
    }
    .task(id: isOver || isIn) {
      guard isLive, !isOver, !isIn else { return }
      repeat {
        try? await Task.sleep(for: .milliseconds(1500))
        // An open menu does nothing once the control it came from has gone.
      } while !Task.isCancelled && NSApp.windows.contains { $0 is MenuPanel && $0.isVisible }
      if !Task.isCancelled { isLive = false }
    }
  }

  private func reach() { (isReached, isLive) = (true, true) }

  /// The pointer was here already, as after a scroll, so the control was not made until this press: it is pressed again.
  private func pressAgain() {
    let press = NSApp.currentEvent
    isLive = true
    Task {
      try? await Task.sleep(for: .milliseconds(30))
      guard let press, let window = press.window else { return }
      for kind in [NSEvent.EventType.leftMouseDown, .leftMouseUp] {
        let event = NSEvent.mouseEvent(
          with: kind, location: press.locationInWindow, modifierFlags: press.modifierFlags,
          timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber, context: nil,
          eventNumber: 0, clickCount: 1, pressure: kind == .leftMouseDown ? 1 : 0)
        if let event { NSApp.postEvent(event, atStart: false) }
      }
    }
  }
}
