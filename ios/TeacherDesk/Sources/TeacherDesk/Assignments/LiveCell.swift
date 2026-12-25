import AppKit
import SwiftUI

/// A date among many, drawn only as words until it is wanted. The system's date box is dear to make: Bulk Edit's thirty
/// took half the time it needs to open (Dec 25 2026). It is made as the pointer comes over it, as the keyboard gets to it,
/// and always while VoiceOver is on, and goes again a moment after it is left.
struct LiveCell<Rest: View, Live: View>: View {
  let name: String
  let value: String
  @ViewBuilder let live: Live
  @ViewBuilder let rest: Rest

  @State private var isLive = false
  @State private var isOver = false
  /// Got to by the keyboard, so the control has it as soon as it is made.
  @State private var isReached = false
  /// Pressed before it was made: what to do with it once it is there.
  @State private var press: (@MainActor () -> Void)?
  @FocusState private var isIn: Bool
  @FocusState private var isAt: Bool
  @Environment(\.accessibilityVoiceOverEnabled) private var hasVoiceOver

  var body: some View {
    ZStack(alignment: .leading) {
      if isLive || hasVoiceOver {
        live
          .focused($isIn)
          .onAppear {
            let (hasKeyboard, press) = (isReached, press)
            (isReached, self.press) = (false, nil)
            // Its own box is there to take the keyboard, or a press, only after this.
            DispatchQueue.main.async {
              if hasKeyboard { isIn = true }
              DispatchQueue.main.async { press?() }
            }
          }
      } else {
        rest
          .contentShape(.rect)
          // Typed in, so Tab stops here whatever the Mac's own keyboard setting is.
          .focusable(true, interactions: .edit)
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
      try? await Task.sleep(for: .milliseconds(1500))
      if !Task.isCancelled { isLive = false }
    }
  }

  private func reach() { (isReached, isLive) = (true, true) }

  /// The pointer was here already, as after a scroll, so the control was not made until this press: it is pressed again.
  private func pressAgain() {
    if let event = NSApp.currentEvent, let window = event.window {
      let at = event.locationInWindow
      press = {
        for kind in [NSEvent.EventType.leftMouseDown, .leftMouseUp] {
          let again = NSEvent.mouseEvent(
            with: kind, location: at, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime,
            windowNumber: window.windowNumber, context: nil, eventNumber: 0, clickCount: 1,
            pressure: kind == .leftMouseDown ? 1 : 0)
          if let again { NSApp.postEvent(again, atStart: false) }
        }
      }
    }
    isLive = true
  }
}
