import SwiftUI
import TeacherKit

/// What an open card scrolls to: a whole student, or one row or box of theirs. A student can be in two open cards.
enum CardScroll: Hashable {
  case student(_ card: String, Door.StudentId)
  case place(_ card: String, CardFocus)
}

extension Rules.WorkBlock {
  /// By this a card's list can scroll to a student it has not drawn.
  subscript(in card: String) -> CardScroll { .student(card, studentId) }
}

/// Moves the keyboard down an open card. A card draws only the students near the window, and SwiftUI can't give the
/// keyboard to one that isn't drawn: it stayed on the last that was, and took every level meant for those below. A key
/// pressed before the keyboard is where it is going is not the student's it is leaving: a row passes it on, and a box
/// has it wait.
@MainActor
final class CardKeyboard {
  let card: String
  fileprivate weak var spot: NobodysKeys.Spot?
  private var window: NSWindow? { spot?.window }
  /// Where it is sent, until a key is pressed there: SwiftUI says it is there a little before it is.
  private var goal: CardFocus?
  private var isSaidThere = false
  /// The next student is on the way in, and where it goes among theirs isn't known yet.
  private var isLeaving = false
  private var went = ContinuousClock.now
  /// How long it may take to arrive. A busy Mac can need seconds for one student, and giving up drops what was typed.
  private static let patience = Duration.seconds(10)
  private var early: [NSEvent] = []
  private var (isSending, isTaken) = (false, false)
  private var clicks: Any?
  /// How many times each is drawn: a row that changes its shape is there twice for a moment.
  private var drawn: [CardFocus: Int] = [:]

  init(card: String) { self.card = card }

  func go(
    to place: CardFocus, of student: Door.StudentId, _ at: FocusState<CardFocus?>.Binding, _ model: AssignmentsModel
  ) {
    (goal, isSaidThere, isLeaving, went) = (place, false, false, .now)
    // A click puts it where the pointer is instead.
    clicks =
      clicks
      ?? NSEvent.addLocalMonitorForEvents(matching: .leftMouseDown) { [weak self] event in
        MainActor.assumeIsolated { self?.stay() }
        return event
      }
    if drawn[place, default: 0] > 0 { at.wrappedValue = place } else { model.follow(.student(card, student)) }
    watch()
  }

  /// Another student takes this one's place in the card, and `go` follows.
  func leave() {
    stay()
    (isLeaving, went) = (true, .now)
    spot?.take()
    watch()
  }

  /// There is nowhere to go, or it didn't get there. No box has the keyboard, and what is typed acts on nothing.
  func goNowhere() {
    stay()
    spot?.take()
  }

  /// Return selects all that is in a box, and the next letter would take its place.
  func goAfterWords() {
    Task { (window?.firstResponder as? NSTextView)?.moveToEndOfDocument(nil) }
  }

  /// Sees to it that it arrives. While no box has the keyboard, what is typed waits in the spot, and not on the page.
  private func watch() {
    let mine = went
    Task {
      while went == mine, goal != nil || isLeaving {
        let isInBox = window?.firstResponder is NSTextView
        if isSaidThere, isInBox || goal?.isRow == true { return await send() }
        if went.duration(to: .now) > Self.patience { return goNowhere() }
        if !isInBox, window?.firstResponder === window { spot?.take() }
        try? await Task.sleep(for: .milliseconds(5))
      }
    }
  }

  /// A key pressed while no box has the keyboard. False for Escape, which goes on to the card's heading.
  fileprivate func takesNobodys(_ key: NSEvent) -> Bool {
    if key.keyCode == 53 {
      stay()
      return false
    }
    // One that waited, come here too soon: `send` puts it back in line.
    if isSending { return true }
    if goal != nil || isLeaving { early.append(key) }
    if isSaidThere { Task { await send() } }
    return true
  }

  /// It is there. The page keeps it whole in view, unless the pointer pressed it: that must not move under it.
  func came(to place: CardFocus, _ model: AssignmentsModel) {
    let isPressed = [.leftMouseDown, .leftMouseUp].contains(NSApp.currentEvent?.type)
    // Elsewhere before it is there is the way here, as a Tab that waited: what waits behind it is still to be pressed.
    if place == goal { isSaidThere = true } else if isSaidThere || isPressed { stay() }
    if !isPressed { model.follow(.place(card, place)) }
    if !early.isEmpty { Task { await send() } }
  }

  /// It goes nowhere, and what was pressed for there is dropped.
  func stay() {
    (goal, isSaidThere, isLeaving, early) = (nil, false, false, [])
    if let clicks { NSEvent.removeMonitor(clicks) }
    clicks = nil
  }

  /// Presses what waited, each once the keyboard is where the one before it went.
  private func send() async {
    while goal == nil || isSaidThere, !early.isEmpty {
      let key = early.removeFirst()
      (isSending, isTaken) = (true, false)
      window?.sendEvent(key)
      isSending = false
      if !isTaken {
        guard went.duration(to: .now) < Self.patience else { return goNowhere() }
        early.insert(key, at: 0)
      }
      try? await Task.sleep(for: .milliseconds(isTaken ? 1 : 10))
    }
  }

  fileprivate func isDrawn(_ place: CardFocus, _ isDrawn: Bool = true) {
    drawn[place, default: 0] += isDrawn ? 1 : -1
  }

  fileprivate func isWanted(at place: CardFocus) -> Bool { goal == place && !isSaidThere }

  /// The row a key pressed in this one is for, when that is another.
  func bound(from place: CardFocus) -> CardFocus? {
    if goal == place { arrive() }
    return goal
  }

  /// Whether a key pressed here waits: the keyboard is on its way elsewhere, or keys before it still wait.
  fileprivate func holds(_ press: KeyPress, at place: CardFocus) -> Bool {
    if goal == place, isSending || early.isEmpty { arrive() }
    if isSending {
      isTaken = goal == nil
      return !isTaken
    }
    guard case .box = place, goal != nil || !early.isEmpty, press.key != .escape,
      press.modifiers.isDisjoint(with: [.command, .control, .option])
    else { return false }
    // It will not come. This key is lost, which shows. In the wrong student's box it would not.
    if goal != nil, went.duration(to: .now) > Self.patience {
      goNowhere()
      return true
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

  /// A key is pressed where it was sent.
  private func arrive() {
    let waiting = early
    stay()
    early = waiting
  }
}

extension CardFocus {
  fileprivate var isRow: Bool { if case .row = self { true } else { false } }
}

/// Has the keyboard while no row or box of the card does. Nothing typed then may press a button of the page, or go in the
/// name of a module, which is where Tab starts from nothing. Tab never comes here.
struct NobodysKeys: NSViewRepresentable {
  let keys: CardKeyboard
  /// Escape goes on to the card's heading.
  let out: () -> Void

  func makeNSView(context: Context) -> Spot {
    let spot = Spot()
    keys.spot = spot
    return spot
  }

  func updateNSView(_ spot: Spot, context: Context) {
    spot.pressed = { [keys, out] in if !keys.takesNobodys($0) { out() } }
  }

  final class Spot: NSView {
    fileprivate var pressed: (NSEvent) -> Void = { _ in }
    override var acceptsFirstResponder: Bool { true }
    override var canBecomeKeyView: Bool { false }
    override func hitTest(_ point: NSPoint) -> NSView? { nil }
    override func isAccessibilityElement() -> Bool { false }
    override func keyDown(with event: NSEvent) { pressed(event) }
    fileprivate func take() { window?.makeFirstResponder(self) }
  }
}

/// A row or box of an open card that the keyboard can be in.
struct TakesKeyboard: ViewModifier {
  let place: CardFocus
  let at: FocusState<CardFocus?>.Binding
  let keys: CardKeyboard

  func body(content: Content) -> some View {
    content
      .focused(at, equals: place)
      .onKeyPress(phases: [.down, .repeat]) { keys.holds($0, at: place) ? .handled : .ignored }
      // With a little of what is next, so that is drawn before it is gone to.
      .background { Color.clear.padding(-Look.space6).id(CardScroll.place(keys.card, place)) }
      .onAppear {
        keys.isDrawn(place)
        if keys.isWanted(at: place) { at.wrappedValue = place }
      }
      .onDisappear { keys.isDrawn(place, false) }
      // The server has named the work, and its boxes go by that now.
      .onChange(of: place) { was, now in
        keys.isDrawn(was, false)
        keys.isDrawn(now)
      }
  }
}
