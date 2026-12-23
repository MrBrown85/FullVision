import AppKit
import SwiftUI
import TeacherKit

extension Grader {
  /// Does what a key does here (model/keys.ts). False when it does nothing: it goes on to where the keyboard is.
  func press(_ key: GridKey, isHeld: Bool = false) async -> Bool {
    let isTyped = typed.map { $0.text != saved(in: $0.box) } ?? false
    let does = try? await desk.door.rules.graderKeyDoes(
      key.name, focus: ruled, isTyped: isTyped, hasShift: key.shift, hasModifier: isHeld)
    guard let does, does.does != .nothing else { return false }
    let card = shown.cards.first { focus == .card($0.rowId) }
    switch does.does {
    case .nothing: break
    case .previous: step(\.previous)
    case .next, .saveNext: step(\.next)
    case .cardAbove: move(-1)
    case .cardBelow: move(1)
    case .level: if let card { act { try await $0.levelPicked($1, rowId: card.rowId, key: does.level) } }
    case .plusMinus: if let card { act { try await $0.plusMinusPicked($1, rowId: card.rowId, sign: does.sign) } }
    case .putBack: putBack()
    case .leave: went(to: .page)
    case .close: close()
    case .undo: undo()
    case .redo: redo()
    }
    return true
  }

  private var ruled: Rules.GraderFocus {
    switch focus {
    case .card: .card
    case .check: .check
    case .box(.score): .score
    case .box(.comment): .comment
    case .box(.number): .number
    case .page, nil: .page
    }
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
    keys.drawn = KeyTaker.Page(cell: grader.shown.cell, stepping: grader.stepping)
    keys.window?.title = grader.shown.bar.title
  }

  static func dismantleNSView(_ keys: KeyTaker, coordinator: ()) { keys.stop() }

  final class KeyTaker: NSView {
    struct Page: Equatable {
      let cell: Door.Cell
      let stepping: Int
    }

    private let grader: Grader
    /// The page as it is on screen, which follows the Grader by a moment.
    var drawn: Page? { didSet { if drawn != oldValue { DispatchQueue.main.async { self.next() } } } }
    private var waiting: [NSEvent] = []
    private var isAsking = false
    private var watching: Any?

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
      window.preventsApplicationTerminationWhenModal = false
      watching = NSEvent.addLocalMonitorForEvents(matching: .keyDown) { [weak self] event in
        MainActor.assumeIsolated { self?.takes(event) == true } ? nil : event
      }
    }

    func stop() {
      if let watching { NSEvent.removeMonitor(watching) }
      watching = nil
    }

    private var isReady: Bool {
      !isAsking && grader.stepping == 0 && drawn == Page(cell: grader.shown.cell, stepping: 0)
    }

    private func takes(_ event: NSEvent) -> Bool {
      // A key held with ⌘ is the menu bar's, all but Return, and one that is part of a letter being composed is the
      // keyboard's.
      guard event.window === window, !event.modifierFlags.contains(.command) || Self.isReturn(event) else {
        return false
      }
      let editor = window?.firstResponder as? NSTextView
      if editor?.hasMarkedText() == true { return false }
      // Letters go straight into the box they are typed in.
      if editor != nil, isReady, waiting.isEmpty, event.specialKey == nil, event.keyCode != Self.escape { return false }
      waiting.append(event)
      next()
      return true
    }

    private static let escape: UInt16 = 53
    private static func isReturn(_ event: NSEvent) -> Bool { event.keyCode == 36 || event.keyCode == 76 }

    private func next() {
      guard isReady, !waiting.isEmpty else { return }
      let event = waiting.removeFirst()
      isAsking = true
      Task {
        // Of those held with ⌘, ⌃ or ⌥, the page has a use for Return alone.
        let key = GridKey(event) ?? (Self.isReturn(event) ? GridKey(name: "Enter") : nil)
        let isHeld = !event.modifierFlags.isDisjoint(with: [.command, .control, .option])
        let isTaken = if let key { await grader.press(key, isHeld: isHeld) } else { false }
        isAsking = false
        if !isTaken { window?.sendEvent(event) }
        next()
      }
    }
  }
}
