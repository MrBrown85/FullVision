import AppKit
import SwiftUI
import TeacherKit

extension Grader {
  /// Does what a key does here (model/keys.ts). False when it does nothing: it goes on to where the keyboard is.
  func press(_ key: GridKey, held: NSEvent.ModifierFlags = []) async -> Bool {
    // The question over the page has the keyboard.
    if asked != nil { return true }
    let hasCommand = !held.isDisjoint(with: [.command, .control]) && !held.contains(.option)
    let returns = try? await rules.isReturnKey(
      key.name, focus: ruled, hasCommand: hasCommand, isHeld: key.isHeld, hasDraft: shown.bar.isDoneGrey)
    if returns == true {
      give(.returnNext, on: place)
      return true
    }
    if held.isEmpty, !key.shift, await offers(key) { return true }
    let hasModifier = !held.isDisjoint(with: [.command, .control, .option])
    let (cell, card) = (shown.cell, shown.cards.first { focus == .card($0.rowId) })
    let does = try? await rules.graderKeyDoes(
      key.name, focus: ruled, isTyped: isTyped, hasShift: key.shift, hasModifier: hasModifier, isHeld: key.isHeld)
    switch does?.does {
    case .nothing, nil: return false
    case .taken: break
    case .previous: step(\.previous)
    case .next, .saveNext: step(\.next)
    case .cardAbove: move(-1)
    case .cardBelow: move(1)
    case .level: if let card, let does { pick(does.level, on: card.rowId, for: cell) }
    case .plusMinus: if let card, let does { pick(sign: does.sign, on: card.rowId, for: cell) }
    case .putBack: putBack()
    case .leave: goBack()
    case .close: close()
    case .undo: undo()
    case .redo: undo(again: true)
    }
    return true
  }

  /// ↓ and ↑ in an empty comment go through what it offers, each whole in grey, and Return takes the one there.
  private func offers(_ key: GridKey) async -> Bool {
    guard case .box(let box) = focus, box.isComment, text(in: box).isEmpty else { return false }
    if key.name == "Enter", !grey.isEmpty {
      take(grey, in: box)
      return true
    }
    guard let next = (try? await rules.greyAfter(key.name, grey: grey, texts: offered)) ?? nil else { return false }
    grey = next
    return true
  }

  private var ruled: Rules.GraderFocus {
    switch focus {
    case .card: .card
    case .check: .check
    case .box(.score): .score
    case .box(.comment), .box(.row): .comment
    case .box(.number): .number
    case .page, nil: .page
    }
  }

  /// Where the keyboard starts: the first criterion, so 1 to 4 grade it at once, or a benchmark's first number.
  fileprivate var first: Focus {
    if let card = shown.cards.first { return .card(card.rowId) }
    guard !shown.isLocked, let benchmark = shown.benchmark, let box = benchmark.measures.first?.boxes.first
    else { return .page }
    return .box(.number(benchmark.window, box.field))
  }

  private func move(_ by: Int) {
    guard let at = shown.cards.firstIndex(where: { focus == .card($0.rowId) }),
      shown.cards.indices.contains(at + by)
    else { return }
    focus = .card(shown.cards[at + by].rowId)
  }
}

/// Takes every key pressed in the Grader's window before anything on it does, and asks the rules what it does. A key
/// pressed while the next student is on their way waits, and then goes to them: nothing typed fast after Return can land
/// on the student before.
struct GraderKeys: NSViewRepresentable {
  let grader: Grader

  func makeNSView(context: Context) -> KeyTaker { KeyTaker(grader) }

  func updateNSView(_ keys: KeyTaker, context: Context) {
    keys.window?.title = grader.shown.bar.title
    let cell = grader.shown.cell
    if keys.drawn != cell { DispatchQueue.main.async { keys.hasDrawn(cell) } }
  }

  static func dismantleNSView(_ keys: KeyTaker, coordinator: ()) { keys.stop() }

  final class KeyTaker: NSView {
    private enum Waiting {
      case key(NSEvent)
      /// Pressed before the Grader was up.
      case early(GridKey)
      case undo(again: Bool)
    }

    private let grader: Grader
    /// Whose page is on screen, which follows the Grader by a moment.
    private(set) var drawn: Door.Cell?
    private var waiting: [Waiting] = []
    private var isAsking = false
    private var held: Date?
    private var watching: Any?
    /// Where the first click of a double one was.
    private weak var firstClicked: NSWindow?
    /// The mouse went down on a press that counts for nothing.
    private var isSecond = false

    init(_ grader: Grader) {
      self.grader = grader
      super.init(frame: .zero)
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { nil }

    /// The app can still be told to quit: what is typed is saved first.
    override func viewDidMoveToWindow() {
      super.viewDidMoveToWindow()
      stop()
      guard let window else { return }
      grader.keys = self
      window.preventsApplicationTerminationWhenModal = false
      window.title = grader.shown.bar.title
      watching = NSEvent.addLocalMonitorForEvents(matching: [.keyDown, .leftMouseDown, .leftMouseUp]) {
        [weak self] event in
        MainActor.assumeIsolated {
          (event.type == .keyDown ? self?.takes(event) : self?.isSecondClick(event)) == true
        } ? nil : event
      }
      next()
    }

    func stop() {
      guard let watching else { return }
      NSEvent.removeMonitor(watching)
      self.watching = nil
      Self.refuseSecondClick()
    }

    /// The first click of a double one closed the Grader. The second counts for nothing on the page behind it.
    private static func refuseSecondClick() {
      var watching: Any?
      watching = NSEvent.addLocalMonitorForEvents(matching: [.leftMouseDown, .leftMouseUp]) { event in
        if event.clickCount > 1 { return nil }
        if let last = watching { NSEvent.removeMonitor(last) }
        watching = nil
        return event
      }
    }

    /// Another student is on screen. Undo in a box must not bring back what was typed for the one before.
    func hasDrawn(_ cell: Door.Cell) {
      let isFirst = drawn == nil
      drawn = cell
      for undo in [window?.undoManager, editor?.undoManager] { undo?.removeAllActions() }
      if grader.shown.startsOnScore {
        if grader.focus == .box(.score) { editor?.selectAll(nil) } else { grader.focus = .box(.score) }
      } else if isFirst {
        grader.focus = grader.first
      } else if grader.shown.benchmark != nil {
        // Its boxes are the student's own: the next one starts from the page.
        grader.focus = .page
      }
      next()
    }

    private var editor: NSTextView? { grader.editor }

    private var isReady: Bool {
      let isBox = if case .box = grader.focus { true } else { false }
      return !isAsking && grader.stepping == 0 && drawn == grader.shown.cell && (editor != nil) == isBox
    }

    /// The second press of a double click counts for nothing but on ‹ and ›, which stay where they are, and in a box,
    /// where it picks a word. Anything else can have changed under the mouse with the first: a menu, a question or the
    /// Undo has closed over a level, a level has its + there, the page has scrolled or is the next student's.
    func isSecondClick(_ event: NSEvent) -> Bool {
      guard let on = event.window else { return false }
      if event.type == .leftMouseDown {
        if event.clickCount == 1 {
          firstClicked = on
          let hit = on.contentView?.superview?.hitTest(event.locationInWindow)
          grader.countsTwice = hit is NSText || hit is NSTextField
        }
        // Settings keeps its own double clicks.
        let isHere = on === window || on.sheetParent === window
        isSecond = event.clickCount > 1 && (isHere ? !grader.countsTwice : on !== firstClicked)
      }
      return isSecond
    }

    private func takes(_ event: NSEvent) -> Bool {
      // A key that is part of a letter being composed is the keyboard's.
      guard event.window === window, editor?.hasMarkedText() != true else { return false }
      if event.modifierFlags.contains(.command), !event.isReturn {
        // One held with ⌘ is the menu bar's. But the Edit menu's Undo doesn't know of the keys still waiting, and is grey
        // until the page is drawn again after a change.
        guard event.isUndo, grader.canUndo || isAsking || !waiting.isEmpty else { return false }
        undo(again: event.modifierFlags.contains(.shift))
        return true
      }
      if grader.early.isEmpty, waiting.isEmpty, isReady, editor != nil, event.isLetter { return false }
      next(.key(event))
      return true
    }

    /// Undo, or Redo, once the keys pressed before it have done what they do.
    func undo(again isRedo: Bool = false) { next(.undo(again: isRedo)) }

    /// Gives the first key waiting its turn, once the student it is for is on screen with the keyboard in their box.
    private func next(_ last: Waiting? = nil) {
      waiting = grader.early.map(Waiting.early) + waiting + (last.map { [$0] } ?? [])
      grader.early = []
      guard !waiting.isEmpty, !isAsking, window != nil else { return }
      guard isReady else {
        // A box that can't take the keyboard, or won't let it go, doesn't hold it for ever.
        if let held, held.timeIntervalSinceNow < -5 {
          grader.focus = .page
          window?.makeFirstResponder(nil)
        }
        held = held ?? .now
        Self.cancelPreviousPerformRequests(withTarget: self)
        return perform(#selector(again), with: nil, afterDelay: 0.01)
      }
      (held, isAsking) = (nil, true)
      let key = waiting.removeFirst()
      Task {
        await give(key)
        isAsking = false
        next()
      }
    }

    @objc private func again() { next() }

    private func give(_ waiting: Waiting) async {
      switch waiting {
      case .undo(let isRedo): grader.undo(again: isRedo)
      case .early(let key) where key == .undo || key == .redo: grader.undo(again: key == .redo)
      case .early(let key):
        if await !grader.press(key), key.name.count == 1 {
          editor?.insertText(key.name, replacementRange: NSRange(location: NSNotFound, length: 0))
        }
      case .key(let event):
        // Of those held with ⌘, ⌃ or ⌥, the page has a use for Return alone.
        let key = GridKey(event) ?? (event.isReturn ? GridKey(name: "Enter", isHeld: event.isARepeat) : nil)
        if let key, await grader.press(key, held: event.modifierFlags) { return }
        if event.isReturn, grader.isInComment {
          // ⌘Return with nothing to return yet adds no line.
          if event.modifierFlags.isDisjoint(with: [.command, .control]) {
            editor?.insertNewlineIgnoringFieldEditor(nil)
          }
        } else {
          window?.sendEvent(event)
          if event.keyCode == 48 { grader.startAtTheEnd() }
        }
      }
    }
  }
}

extension NSEvent {
  fileprivate var isReturn: Bool { keyCode == 36 || keyCode == 76 }
  /// ⌘Z or ⌘⇧Z.
  fileprivate var isUndo: Bool {
    charactersIgnoringModifiers?.lowercased() == "z" && modifierFlags.isDisjoint(with: [.control, .option])
  }
  /// It types something, and has no other use on the page.
  fileprivate var isLetter: Bool { specialKey == nil && keyCode != 53 }
}
