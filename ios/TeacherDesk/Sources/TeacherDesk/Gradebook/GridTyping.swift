import AppKit
import TeacherKit

extension GridKey {
  /// The keys that move through the grid, by the names the page rules know them by (model/moves.ts).
  static let moves: [UInt16: String] = [
    123: "ArrowLeft", 124: "ArrowRight", 125: "ArrowDown", 126: "ArrowUp", 48: "Tab",
  ]
  /// The keys with a name of their own that are typed on a score (model/act.ts).
  private static let named: [UInt16: String] = [
    36: "Enter", 76: "Enter", 51: "Backspace", 117: "Delete", 53: "Escape",
  ]

  /// ⌘Z and ⌘⇧Z, which the Edit menu gives: they wait their turn with the keys.
  static let undo = GridKey(name: "Undo")
  static let redo = GridKey(name: "Redo")

  var isMove: Bool { Self.moves.values.contains(name) }

  /// A key the grid takes: one that moves, one with a name, or a letter, digit or sign. Nil with ⌘, ⌃ or ⌥ held.
  init?(_ event: NSEvent) {
    guard event.modifierFlags.isDisjoint(with: [.command, .control, .option]) else { return nil }
    let shift = event.modifierFlags.contains(.shift)
    if let name = Self.moves[event.keyCode] ?? Self.named[event.keyCode] {
      self.init(name: name, shift: shift, isHeld: event.isARepeat)
    } else if let typed = event.charactersIgnoringModifiers, typed.count == 1,
      typed.unicodeScalars.allSatisfy(\.isASCII),
      typed >= " "
    {
      self.init(name: typed, shift: shift, isHeld: event.isARepeat)
    } else {
      return nil
    }
  }
}

/// Typing in the grid: one key at a time, the box over a cell, the words beside it, and the menus.
extension GridScroll {
  func send(_ key: GridKey) {
    if model.isForGrader(key) || opensNameMenu(key) { return }
    // Escape puts the card away, whatever else it lets go of.
    if key.name == "Escape" { cards.close() }
    (isBusy, cards.byKey) = (true, key.isMove)
    if key.isMove {
      model.press(key.name, shift: key.shift) { [weak self] back in self?.leave(back: back) }
    } else {
      model.type(key.name)
    }
    answer()
  }

  /// The page has answered the last key, and what it changed is on screen: the next key waiting has its turn. It goes to
  /// the box if one has opened, as it would have had the box opened at once.
  func settle() {
    (isBusy, cards.byKey) = (false, false)
    while !isBusy, !waiting.isEmpty {
      let key = waiting.removeFirst()
      if key == .undo || key == .redo {
        takeBack(key)
      } else if let field {
        field.take(key)
      } else {
        send(key)
      }
    }
    if !isBusy, let field, field.isInLine { field.takeKeyboard() }
  }

  func inLine(_ undo: GridKey) {
    if model.grading != nil { return }
    if isBusy { waiting.append(undo) } else { takeBack(undo) }
  }

  private func takeBack(_ undo: GridKey) {
    if model.isForGrader(undo) { return }
    let isRedo = undo == .redo
    guard let field else { return isRedo ? model.redo() : model.undo() }
    let boxs = field.text.currentEditor()?.undoManager
    if isRedo { boxs?.redo() } else { boxs?.undo() }
  }

  /// Puts the box and the words by their cells, wherever those are now.
  func lay(_ over: GridOver) {
    let box = marks.typing.map { cells.box(Int($0.row), Int($0.column)) }
    if over.box != field?.open {
      let hadKeyboard = field.map { window?.firstResponder === $0.text.currentEditor() } ?? false
      field?.removeFromSuperview()
      field = nil
      if let open = over.box {
        let made = ScoreField(open, over: box ?? .zero, percentOf: model.percent) { [weak self] text, isTyped, key in
          self?.boxEnded(text, isTyped, key)
        }
        // It is open again on a score that wasn't saved. The keys waiting were for the next student.
        if open.unsaved != nil { waiting = [] }
        cells.addSubview(made)
        field = made
        // With keys still waiting for it, one pressed now would get in before them: `settle` gives it the keyboard.
        if isBusy { made.isInLine = true } else { made.takeKeyboard() }
      } else if hadKeyboard {
        window?.makeFirstResponder(self)
      }
    }
    if let field {
      // One whose student has left the page saves what was typed.
      if let box { field.lie(over: box) } else { field.leave() }
    }
    guard over.said != bubble?.said else { return placeBubble() }
    bubble?.removeFromSuperview()
    bubble = over.said.map(TipBubble.init)
    if let bubble {
      addSubview(bubble)
      placeBubble()
      bubble.fadeIn()
      NSAccessibility.post(
        element: window ?? self, notification: .announcementRequested,
        userInfo: [.announcement: bubble.said.words, .priority: NSAccessibilityPriorityLevel.high.rawValue])
    }
  }

  /// The box is done with. A key that ended it gives the keyboard back to the grid, where the next keys wait their turn.
  private func boxEnded(_ text: String, _ isTyped: Bool, _ key: GridKey) {
    isBusy = true
    if !key.name.isEmpty { window?.makeFirstResponder(self) }
    model.endBox(text, isTyped: isTyped, key: key.name, shift: key.shift)
    answer()
  }

  /// Keeps the words by their cell as the sheet scrolls. They name the student, so they are still said, by the names,
  /// when the cell has left the page.
  func placeBubble() {
    guard let bubble else { return }
    let layout = shown.layout
    let top = NSRect(x: layout.names, y: contentView.bounds.minY + layout.head, width: 0, height: layout.row)
    let onSheet = shown.place(of: .score(bubble.said.at)).map { cells.box(Int($0.row), Int($0.column)) } ?? top
    bubble.setFrameOrigin(bubble.origin(by: convert(onSheet, from: cells), in: bounds))
  }

  // MARK: Menus

  /// A right-click, or a click with Control: the menu on a score, on a title, or on a student's name. False when there
  /// is none.
  func askMenu(at inWindow: NSPoint) -> Bool {
    switch hit(inWindow) {
    case .score(let row, let column) where row < shown.layout.rows:
      askCellMenu(Rules.Place(row: Double(row), column: Double(column)), at: inWindow)
      return true
    case .slanted(let column):
      if let column { askTitleMenu(on: column, at: inWindow) }
      return true
    case .heading(let column), .returns(_, let column):
      askTitleMenu(on: column, at: inWindow)
      return true
    case .name(let row, _):
      askNameMenu(row, at: inWindow)
      return true
    default:
      return false
    }
  }

  /// The menu on a score, open at a point in the window.
  private func askCellMenu(_ place: Rules.Place, at inWindow: NSPoint) {
    guard case .score(let score)? = shown.chosen(at: place) else { return }
    window?.makeFirstResponder(self)
    choose(place)
    Task { [weak self] in
      guard let self else { return }
      await hold(row: Int(place.row), column: Int(place.column)) {
        let asked = await menus.cell(score)
        popUp(asked, at: inWindow) { [weak self] id in
          if let action = Rules.CellAction(rawValue: id) { self?.menus.cellChose(action, score) }
        }
      }
    }
  }

  /// A screen reader asked for the menu on a cell: it opens under the cell, or under the name.
  func askMenu(on place: Rules.Place) {
    let (row, column) = (Int(place.row), Int(place.column))
    guard row < shown.layout.rows else { return }
    if column == GridLayout.name { return askNameMenu(row, at: nil) }
    guard shown.layout.columns.indices.contains(column) else { return }
    let box = cells.box(row, column)
    askCellMenu(place, at: cells.convert(NSPoint(x: box.minX, y: box.maxY), to: nil))
  }

  /// A click on a slanted title opens its menu, once it is no longer the first of two. A double-click types down the
  /// column (web/useTitleMenu.ts, with its wait).
  func pressTitle(_ column: Int?, _ event: NSEvent) {
    clicked?.cancel()
    guard let column else { return }
    if event.clickCount > 1 { return typeDown(column) }
    clicked = Task { [weak self] in
      try? await Task.sleep(for: .milliseconds(260))
      if !Task.isCancelled { self?.askTitleMenu(on: column, at: event.locationInWindow) }
    }
  }

  private func typeDown(_ column: Int) {
    isBusy = true
    model.typeDown(column)
    answer()
  }

  func askTitleMenu(on column: Int, at inWindow: NSPoint) {
    guard let work = shown.work(under: column) else { return }
    Task { [weak self] in
      guard let self else { return }
      tips.close()
      await hold(column: column) {
        let asked = await menus.title(work)
        popUp(asked, at: inWindow) { [weak self] id in
          self?.opener = self?.window?.firstResponder
          if let action = Rules.TitleAction(rawValue: id) { self?.menus.titleChose(action, work) }
        }
      }
    }
  }

  /// Comes back once the menu has closed.
  func popUp(_ asked: MenuAsked, at inWindow: NSPoint, chose: @escaping (String) -> Void) {
    guard !asked.groups.isEmpty else { return }
    let lines = LineMenu(chose: chose)
    picker = lines
    menus.open(lines.menu(asked), convert(inWindow, from: nil), self)
  }
}
