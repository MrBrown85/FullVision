import AppKit
import TeacherKit

/// The headings by keyboard. The titles are one Tab stop, and so are the codes under them in Competencies: ← → Home and
/// End go along them. Return opens what a click does.
extension HeadsPart {
  /// The heading the keyboard is on, or comes back to, among those there are now.
  var stop: Heading {
    switch last {
    case .code(let at) where !shown.layout.isScores: .code(min(at, shown.layout.columns.count - 1))
    case .title(let at), .code(let at): .title(min(at, shown.sheet.pieces.count - 1))
    }
  }

  func go(to heading: Heading) {
    last = heading
    needsDisplay = true
    guard let grid else { return }
    let first = shown.column(of: stop)
    // As much of a wide title as fits, from its start.
    if case .title(let at) = stop { grid.reveal(row: nil, column: first + shown.sheet.pieces[at].columns.count - 1) }
    grid.reveal(row: nil, column: first)
    grid.explain(stop)
    NSAccessibility.post(element: self, notification: .focusedUIElementChanged)
  }

  static let ways: [UInt16: String] = [123: "ArrowLeft", 124: "ArrowRight", 115: "Home", 119: "End"]

  override func keyDown(with event: NSEvent) {
    guard event.modifierFlags.isDisjoint(with: [.command, .control, .option]) else {
      return super.keyDown(with: event)
    }
    if let way = Self.ways[event.keyCode] { return grid?.goAlong(way) ?? () }
    let column = shown.column(of: stop)
    let isOnCodes = stop == .code(column)
    switch GridKey(event) {
    case GridKey(name: "Enter"), GridKey(name: " "): grid?.open(stop)
    case GridKey(name: "Escape"):
      grid?.tips.close()
      grid?.escape(from: self)
    case GridKey(name: "Tab") where !isOnCodes && !shown.layout.isScores: go(to: .code(column))
    case GridKey(name: "Tab", shift: true) where isOnCodes: go(to: .title(shown.layout.columns[column].piece))
    case GridKey(name: "Tab"): window?.makeFirstResponder(grid)
    default: super.keyDown(with: event)
    }
  }

  /// The Mac's own key for a menu, ⌃Return.
  @objc(showContextMenuForSelection:) func showContextMenu(forSelection sender: Any?) { grid?.askTitleMenu(on: stop) }

  override var acceptsFirstResponder: Bool { !shown.sheet.pieces.isEmpty && !NSApp.isClicking }

  /// Shift-Tab from the scores: to the codes, where there are any.
  func comeBack() {
    let column = shown.column(of: stop)
    window?.makeFirstResponder(self)
    if !shown.layout.isScores { go(to: .code(column)) }
  }

  /// To the Mac the headings are the grid's one stop. Shift-Tab from after the grid comes to them too, and goes on to
  /// the Class Averages, which are the nearer.
  override func becomeFirstResponder() -> Bool {
    if window?.keyViewSelectionDirection == .selectingPrevious {
      Task { [weak self] in self?.window?.makeFirstResponder(self?.grid?.cells) }
    } else {
      go(to: .title(shown.layout.columns[shown.column(of: stop)].piece))
    }
    return true
  }

  override func resignFirstResponder() -> Bool {
    needsDisplay = true
    grid?.tips.close()
    return super.resignFirstResponder()
  }

  // MARK: A screen reader

  override var accessibilityFocusedUIElement: Any? {
    switch stop {
    case .title(let at): spokenHeadings[at]
    case .code(let at): spokenHeadings[shown.sheet.pieces.count + at]
    }
  }

  /// Each heading, a button that says itself in full.
  var spokenHeadings: [GridElement] {
    let titles = shown.sheet.pieces.indices.map { spoken(.title($0), shown.sheet.pieces[$0].assessment.title) }
    guard !shown.layout.isScores else { return titles }
    return titles
      + shown.sheet.pieces.flatMap(\.columns).enumerated().compactMap { at, column in
        guard let row = column.row else { return nil }
        let hasCode = row.isCode && row.about != row.name
        return spoken(.code(at), hasCode ? "\(row.name): \(row.about)" : row.about)
      }
  }

  private func spoken(_ heading: Heading, _ words: String) -> GridElement {
    let button = GridElement()
    button.setAccessibilityRole(.button)
    button.setAccessibilityParent(self)
    button.setAccessibilityLabel(words)
    button.frame = { [weak self] in
      guard let self else { return .zero }
      return onScreen(shown.box(of: heading))
    }
    button.press = { [weak self] in self?.grid?.open(heading) }
    button.menu = { [weak self] in self?.grid?.askTitleMenu(on: heading) }
    return button
  }
}

extension GridShown {
  /// A heading's column, or a title's first.
  func column(of heading: Heading) -> Int {
    switch heading {
    case .title(let at): layout.columns.firstIndex { $0.piece == at } ?? 0
    case .code(let at): at
    }
  }

  /// Where a heading is among the headings. A slanted title's is over its own column, where its foot is.
  @MainActor
  func box(of heading: Heading) -> NSRect {
    let (column, foot) = (layout.columns[column(of: heading)], layout.head - 2)
    let codes = layout.isScores ? foot : foot - GridHeadings.codes
    if case .code = heading { return NSRect(x: column.left, y: codes, width: column.width, height: GridHeadings.codes) }
    let width = layout.isScores ? column.width : sheet.pieces[column.piece].width
    return NSRect(x: column.left, y: 0, width: width, height: codes)
  }

  /// A code in full, or a title too long for its heading.
  @MainActor
  func about(_ heading: Heading) -> HeadingAbout? {
    let column = layout.columns[column(of: heading)]
    let piece = sheet.pieces[column.piece]
    guard case .code = heading else {
      let isCut = layout.isScores ? GridTitles.isCut(piece, in: layout.titleRoom) : GridHeadings.isCut(piece)
      return isCut ? HeadingAbout(words: piece.assessment.title) : nil
    }
    return piece.columns[column.within].row.map { row in
      HeadingAbout(code: row.isCode ? row.name : "", words: row.about, folder: row.folder, iCan: row.iCan)
    }
  }
}

extension GridScroll {
  /// What a heading stands for, under it, once the pointer has rested there.
  func headingTips() -> HoverCard<Heading, HeadingAbout> {
    HoverCard { [weak self] in
      self?.shown.about($0)
    } draw: { [weak self] heading, about, panel in
      guard let self, let window else { return }
      let box = heads.onScreen(shown.box(of: heading))
      panel.show(HeadingTip(about: about), within: HeadingTip.widest, over: window) {
        CardPanel.centred($0, under: box, in: window.frame)
      }
    }
  }

  /// The same at once: a key or a click went to it.
  func explain(_ heading: Heading) {
    tips.close()
    if let about = shown.about(heading) { tips.show(about, on: heading) }
  }

  /// A click on a heading, or Return: a slanted title's menu, an assessment's page, or what a code stands for.
  func open(_ heading: Heading) {
    switch heading {
    case .code: explain(heading)
    case .title where shown.layout.isScores: askTitleMenu(on: heading)
    case .title: menus.page(shown.column(of: heading))
    }
  }

  /// The menu on a heading, under it: a key or a screen reader asked.
  func askTitleMenu(on heading: Heading) {
    let box = shown.box(of: heading)
    askTitleMenu(on: shown.column(of: heading), at: heads.convert(NSPoint(x: box.midX, y: box.maxY), to: nil))
  }

  /// Goes along the headings, or the Class Averages. Which one is next is the page rules' (model/moves.ts, `headingAfter`).
  func goAlong(_ key: String) {
    model.inTurn { [weak self] in
      guard let self else { return }
      let rules = model.desk.door.rules
      func next(_ at: Int, of count: Int) async -> Int? {
        (try? await rules.headingAfter(Double(at), key: key, count: Double(count))).flatMap { $0 }.map { Int($0) }
      }
      if window?.firstResponder === cells {
        if let next = await next(cells.stop, of: shown.layout.columns.count) { cells.go(to: next) }
        return
      }
      switch heads.stop {
      case .title(let at): if let next = await next(at, of: shown.sheet.pieces.count) { heads.go(to: .title(next)) }
      case .code(let at): if let next = await next(at, of: shown.layout.columns.count) { heads.go(to: .code(next)) }
      }
    }
  }

  /// The heading at a point among the upright ones, in Competencies.
  func heading(at point: NSPoint, column: Int) -> Heading {
    let isOnCode = point.y >= shown.layout.head - 2 - GridHeadings.codes
    return isOnCode ? .code(column) : .title(shown.layout.columns[column].piece)
  }
}
