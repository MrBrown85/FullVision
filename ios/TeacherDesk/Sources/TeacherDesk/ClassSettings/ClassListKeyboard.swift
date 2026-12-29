import SwiftUI

/// Moves the keyboard up and down the class list. The list draws only the students near the window, and SwiftUI can't
/// give the keyboard to one that isn't drawn: it stayed where it was, and what was typed next took the place of that
/// student's name or number. A key pressed before the keyboard is where it is going waits for it, and is dropped if it
/// never gets there.
@MainActor
final class ClassListKeyboard {
  typealias Box = ClassStudentsModel.Box

  weak var window: NSWindow?
  var list: ScrollViewProxy?
  /// Where it is on its way to.
  private var goal: Box?
  private var isSaidThere = false
  private var went = ContinuousClock.now
  /// How long it may take to arrive on a busy Mac. Giving up drops what was typed.
  private static let patience = Duration.seconds(10)
  private weak var left: AnyObject?
  private var early: [NSEvent] = []
  private var isSending = false
  private var sending: Task<Void, Never>?
  private var drawn: [Box: Int] = [:]

  /// The box the keys go to by now. SwiftUI says it is there a little before it is.
  private var typedIn: AnyObject? { (window?.firstResponder as? NSTextView)?.delegate }

  func go(to box: Box, _ focus: FocusState<Box?>.Binding) {
    (goal, isSaidThere, went, left) = (box, false, .now, typedIn)
    if drawn[box, default: 0] > 0 { focus.wrappedValue = box } else { list?.scrollTo(box.row) }
    if sending == nil { sending = Task { await send(focus) } }
  }

  /// It is there. The list keeps it in view, unless the pointer pressed it: that must not move under it.
  func came(to box: Box, _ focus: FocusState<Box?>.Binding) {
    let isPressed = [.leftMouseDown, .leftMouseUp].contains(NSApp.currentEvent?.type)
    if box == goal {
      isSaidThere = true
    } else if isPressed {
      stay()
    } else if let goal {
      // SwiftUI heard late of a box on the way, and has put the keyboard back there.
      if drawn[goal, default: 0] > 0 { focus.wrappedValue = goal }
      return
    }
    // With no goal it came by a Tab, which may have waited: what waits behind that is still to be pressed.
    guard !isPressed else { return }
    Task { list?.scrollTo(box) }
  }

  /// It goes nowhere, and what was pressed for there is dropped.
  func stay() { (goal, early) = (nil, []) }

  /// Presses what waited, each once the keyboard is where the one before it went.
  private func send(_ focus: FocusState<Box?>.Binding) async {
    while goal != nil || !early.isEmpty {
      if goal == nil {
        let key = early.removeFirst()
        isSending = true
        window?.sendEvent(key)
        isSending = false
      } else if isSaidThere, let typedIn, typedIn !== left {
        goal = nil
        continue
      } else if went.duration(to: .now) > Self.patience {
        stay()
        // Typed on where it stopped, the words would be the wrong student's.
        focus.wrappedValue = nil
        window?.makeFirstResponder(nil)
      }
      try? await Task.sleep(for: .milliseconds(2))
    }
    sending = nil
  }

  /// Whether a key waits: the keyboard is on its way, or keys before it still wait.
  func holds(_ press: KeyPress) -> Bool {
    guard !isSending, goal != nil || !early.isEmpty, !press.modifiers.contains(.command) else { return false }
    if press.key == .escape {
      stay()
      return false
    }
    let now = NSApp.currentEvent
    let isNow = now?.type == .keyDown && now?.characters == press.characters
    let made = NSEvent.keyEvent(
      with: .keyDown, location: .zero, modifierFlags: press.modifiers.contains(.shift) ? .shift : [],
      timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window?.windowNumber ?? 0,
      context: nil, characters: press.characters, charactersIgnoringModifiers: press.characters, isARepeat: false,
      keyCode: press.key == .return ? 36 : 0)
    if let key = isNow ? now : made { early.append(key) }
    return true
  }

  fileprivate func isDrawn(_ box: Box, _ focus: FocusState<Box?>.Binding) {
    drawn[box, default: 0] += 1
    if goal == box, !isSaidThere { focus.wrappedValue = box }
  }

  fileprivate func isGone(_ box: Box) { drawn[box, default: 0] -= 1 }
}

/// A box of the class list that the keyboard can be in.
struct TakesListKeyboard: ViewModifier {
  let box: ClassStudentsModel.Box
  let focus: FocusState<ClassStudentsModel.Box?>.Binding
  let keys: ClassListKeyboard

  func body(content: Content) -> some View {
    content
      .focused(focus, equals: box)
      .onKeyPress(phases: [.down, .repeat]) { keys.holds($0) ? .handled : .ignored }
      // With the rows beside it, so the next is in view before it is gone to.
      .background { if focus.wrappedValue == box { Color.clear.padding(.vertical, -44).id(box) } }
      .onAppear { keys.isDrawn(box, focus) }
      .onDisappear { keys.isGone(box) }
  }
}
