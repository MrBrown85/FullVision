import AppKit
import TeacherKit

/// What a key does in the Grader (features/grader/model/keys.ts), after what the work and its edge do with it.
extension Grader {
  /// Does what a key does here (model/keys.ts). False when it does nothing: it goes on to where the keyboard is.
  /// `code`: its place on the keyboard, "Digit3" for the 3 over the letters: with Shift it types another character.
  func press(_ key: GridKey, held: NSEvent.ModifierFlags = [], code: String = "") async -> Bool {
    // The question over the page has the keyboard.
    if asked != nil || revising != nil || caughtUp != nil { return true }
    let hasCommand = !held.isDisjoint(with: [.command, .control]) && !held.contains(.option)
    let returns = try? await rules.isReturnKey(
      key.name, focus: ruled, hasCommand: hasCommand, isHeld: key.isHeld, hasDraft: shown.bar.isDoneGrey)
    if returns == true {
      give(.returnNext, on: place)
      return true
    }
    if held.isEmpty, !key.shift, await offers(key) { return true }
    if key.name == "Enter", focus == .box(.reportNote) {
      // One line: Return saves it. Held with ⌘ and nothing to return, it does no more.
      if held.isEmpty { focus = .page }
      return true
    }
    if held.isEmpty, !key.shift, pressEdge(key) { return true }
    if await hears(key, code, hasOther: !held.isDisjoint(with: [.command, .control, .option])) { return true }
    if await marks(key, hasCommand: hasCommand, isHeld: held.contains(.option)) { return true }
    let hasModifier = !held.isDisjoint(with: [.command, .control, .option])
    let marked = await target
    let does = try? await rules.graderKeyDoes(
      key.name, focus: ruled, isTyped: isTyped, hasShift: key.shift, hasModifier: hasModifier, isHeld: key.isHeld)
    switch does?.does {
    case .nothing, nil: return false
    case .taken: break
    case .previous: step(\.previous)
    case .next, .saveNext: step(\.next)
    case .cardAbove: move(-1)
    case .cardBelow: move(1)
    case .level: if let marked, let does { pick(does.level, on: marked.row, for: marked.cell) }
    case .plusMinus: if let marked, let does { pick(sign: does.sign, on: marked.row, for: marked.cell) }
    case .putBack: putBack()
    case .leave: goBack()
    case .close: close()
    case .undo: undo()
    case .redo: undo(again: true)
    }
    return true
  }

  /// The words saved go back in the box, which is left.
  func putBack() {
    typed = nil
    goBack()
  }

  /// On the handle ← and → change the rubric's width, and Return swaps its two sizes. Escape ends a drag of it.
  private func pressEdge(_ key: GridKey) -> Bool {
    let edge = work.edge
    if key.name == "Escape", edge.dragged != nil {
      edge.cancel()
      return true
    }
    guard focus == .edge else { return false }
    switch key.name {
    case "ArrowLeft": edge.nudge(isWider: true)
    case "ArrowRight": edge.nudge(isWider: false)
    case "Enter", " ": if !key.isHeld { edge.swapSize() }
    default: return false
    }
    return true
  }

  /// A recording's keys, before the Grader's own. None of the Grader's is taken.
  private func hears(_ key: GridKey, _ code: String, hasOther: Bool) async -> Bool {
    let listening = work.listening
    guard work.isBeside, let card = listening.shown?.card else { return false }
    let isTyping = if case .box = focus { true } else { false }
    let does = try? await rules.heardKey(
      key.name, code: code, hasShift: key.shift, hasOther: hasOther, isTyping: isTyping)
    switch does?.does {
    case .nothing, nil: return false
    case .play: listening.toggle()
    case .back: listening.jump(-1)
    case .forward: listening.jump(1)
    case .comment: listening.ask(hasRows: !shown.cards.isEmpty)
    case .loop: listening.nextLoop()
    case .slower: listening.speed(isFaster: false)
    case .faster: listening.speed(isFaster: true)
    case .keys: listening.showsKeys = true
    case .part:
      let place = Int(does?.part ?? 0) - 1
      if card.parts.indices.contains(place) { listening.play(card.parts[place].id) }
    }
    return true
  }

  /// Mark Up's keys, before the Grader's own. Escape stops picking words for a comment first.
  private func marks(_ key: GridKey, hasCommand: Bool, isHeld hasOption: Bool) async -> Bool {
    let look = work.look
    if key.name == "Escape", look.isPicking {
      look.isPicking = false
      return true
    }
    guard shown.work?.markUp != nil, work.isBeside, !hasOption, !key.isHeld else { return false }
    let isTyping = if case .box = focus { true } else { false }
    let does = try? await rules.markKeyPressed(
      key.name, focus: ruled, isTyping: isTyping, isDown: look.isDown, hasShift: key.shift, hasCommand: hasCommand)
    switch does?.does {
    case .toggle, .close: look.toggleTools()
    case .hand: look.pick(.hand)
    case .undo, .redo, .nothing, nil: return false
    }
    return true
  }

  /// Undo with the tools down is the last mark's. With none to take back it is the last change's.
  func undoMark(again isRedo: Bool) -> Bool {
    let look = work.look
    guard look.isDown, editor == nil else { return false }
    guard isRedo ? look.marks?.canRedo == true : look.marks?.canUndo == true else { return false }
    look.step(isRedo: isRedo)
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
    case .card, .line: .card
    case .check: .check
    case .box(.score): .score
    case .box(.comment), .box(.row), .box(.reportNote), .box(.answer): .comment
    case .box(.number): .number
    case .page, .edge, nil: .page
    }
  }

  /// Where the keyboard starts: the first criterion, so 1 to 4 grade it at once, or a benchmark's first number.
  var first: Focus {
    if let card = shown.cards.first { return .card(card.rowId) }
    guard !shown.isLocked, let benchmark = shown.benchmark, let box = benchmark.measures.first?.boxes.first
    else { return .page }
    return .box(.number(benchmark.window, box.field))
  }

  /// Whose mark a level key goes to: the student's whose line has the keyboard, or on the row's card, the group's, or
  /// whoever's pages show on a row graded for each. Nil for nobody's.
  private var target: (row: Door.RowId, cell: Door.Cell)? {
    get async {
      let (row, member): (Door.RowId, Door.StudentId?)
      switch focus {
      case .card(let on): (row, member) = (on, nil)
      case .line(let on, let student): (row, member) = (on, student)
      default: return nil
      }
      guard let card = card(row) else { return nil }
      let student = try? await rules.keyTarget(
        card, memberId: member?.rawValue ?? "", openId: shown.cell.studentId, shownId: shown.workCell.studentId)
      return (student ?? nil).map { (row, cell(of: $0)) }
    }
  }

  /// Where ↓ and ↑ stop: each criterion's card, and in it the line of each student graded there on their own.
  private func move(_ by: Int) {
    let stops = shown.cards.flatMap { card in
      [Focus.card(card.rowId)] + (card.own?.lines ?? []).map { .line(card.rowId, $0.studentId) }
    }
    guard let at = stops.firstIndex(where: { $0 == focus }), stops.indices.contains(at + by) else { return }
    focus = stops[at + by]
  }
}
