import AppKit
import SwiftUI
import TeacherKit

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
    /// How often the first key waiting has been tried. Not how long it has waited: the app itself can stand still for seconds
    /// on a busy Mac, and a key pressed then is no less the box's.
    private var tries = 0
    private static let most = 500
    private var watching: Any?
    /// Where the first click of a double one was.
    private weak var firstClicked: NSWindow?
    /// The mouse went down on a press that counts for nothing.
    private var isSecond = false
    /// A key or a scroll since the last press can have brought another student's button to the same place.
    private var hasMoved = false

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
      watching = NSEvent.addLocalMonitorForEvents(matching: [
        .keyDown, .keyUp, .leftMouseDown, .leftMouseUp, .scrollWheel,
      ]) {
        [weak self] event in
        MainActor.assumeIsolated { self?.keeps(event) == true } ? nil : event
      }
      next()
    }

    private func keeps(_ event: NSEvent) -> Bool {
      switch event.type {
      case .scrollWheel:
        hasMoved = true
        return false
      case .keyDown:
        hasMoved = true
        return takes(event)
      case .keyUp:
        if event.keyCode == 49 { grader.work.look.isSpace = false }
        return false
      default: return isSecondClick(event) || isOnBehind(event)
      }
    }

    /// A press on the dimmed page behind closes the Grader, once what is typed is saved.
    private func isOnBehind(_ event: NSEvent) -> Bool {
      guard event.type == .leftMouseDown, let window, event.window === window.sheetParent, window.attachedSheet == nil,
        !window.frame.contains(NSEvent.mouseLocation)
      else { return false }
      grader.close()
      return true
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
        let isFirst = event.clickCount == 1 || hasMoved
        hasMoved = false
        if isFirst {
          firstClicked = on
          let hit = on.contentView?.superview?.hitTest(event.locationInWindow)
          grader.countsTwice = hit is NSText || hit is NSTextField
        }
        // Settings keeps its own double clicks.
        let isHere = on === window || on.sheetParent === window
        isSecond = !isFirst && (isHere ? !grader.countsTwice : on !== firstClicked)
      }
      return isSecond
    }

    private func takes(_ event: NSEvent) -> Bool {
      // A key that is part of a letter being composed is the keyboard's.
      guard event.window === window, editor?.hasMarkedText() != true else { return false }
      if grader.work.isWriting { return startsALine(event) }
      if event.keyCode == 49, holdsSpace(event) { return true }
      if event.modifierFlags.contains(.command), !event.isReturn {
        // One held with ⌘ is the menu bar's. But the Edit menu's Undo doesn't know of the keys still waiting, and is grey
        // until the page is drawn again after a change.
        let hasMark = grader.work.look.isDown && grader.work.look.marks.map { $0.canUndo || $0.canRedo } == true
        guard event.isUndo, grader.canUndo || hasMark || isAsking || !waiting.isEmpty else { return false }
        undo(again: event.modifierFlags.contains(.shift))
        return true
      }
      if grader.early.isEmpty, waiting.isEmpty, isReady, editor != nil, event.isLetter { return false }
      next(.key(event))
      return true
    }

    /// In a note or a comment on the work Return keeps it, and Shift and Return start a line. SwiftUI keeps both to itself.
    private func startsALine(_ event: NSEvent) -> Bool {
      guard event.isReturn, event.modifierFlags.intersection([.shift, .command, .control, .option]) == .shift,
        let box = window?.firstResponder as? NSTextView
      else { return false }
      box.insertNewlineIgnoringFieldEditor(nil)
      return true
    }

    /// Space held makes the pointer the Hand over the work, unless it is typed or presses something.
    private func holdsSpace(_ event: NSEvent) -> Bool {
      let look = grader.work.look
      let isTaken =
        switch grader.focus {
        case .box, .check, .edge: true
        case nil: !(window?.firstResponder is WorkDocument)
        case .page, .card, .line: false
        }
      guard grader.work.isBeside, look.count > 0, !isTaken else { return false }
      look.isSpace = event.type == .keyDown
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
        if tries > Self.most {
          grader.focus = .page
          window?.makeFirstResponder(nil)
        }
        tries += 1
        Self.cancelPreviousPerformRequests(withTarget: self)
        return perform(#selector(again), with: nil, afterDelay: 0.01)
      }
      (tries, isAsking) = (0, true)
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
      case .undo(let isRedo): if !grader.undoMark(again: isRedo) { grader.undo(again: isRedo) }
      case .early(let key) where key == .undo || key == .redo: grader.undo(again: key == .redo)
      case .early(let key):
        if await !grader.press(key), key.name.count == 1 {
          editor?.insertText(key.name, replacementRange: NSRange(location: NSNotFound, length: 0))
        }
      case .key(let event):
        // Of those held with ⌘, ⌃ or ⌥, the page has a use for Return alone.
        let key = GridKey(event) ?? (event.isReturn ? GridKey(name: "Enter", isHeld: event.isARepeat) : nil)
        if let key, await grader.press(key, held: event.modifierFlags, code: event.code) { return }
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
  /// The numbers over the letters, by their place on the keyboard.
  fileprivate var code: String {
    let digits: [UInt16: Int] = [18: 1, 19: 2, 20: 3, 21: 4, 23: 5, 22: 6, 26: 7, 28: 8, 25: 9]
    return digits[keyCode].map { "Digit\($0)" } ?? ""
  }
  /// It types something, and has no other use on the page.
  fileprivate var isLetter: Bool { specialKey == nil && keyCode != 53 }
}
