import AppKit
import Foundation
import SwiftUI
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The Grader in its sheet over the Gradebook, opened on a score as a teacher opens it. Keys go in through the app, as
/// the keyboard's do.
@MainActor
final class GraderInWindow {
  let page: GradebookWindow
  let window: NSWindow
  /// The grid on screen now: SwiftUI can put another in its place as the window opens. The last there was, when the
  /// Gradebook has gone: a test that fails by that says so, and the rest still run.
  var grid: GridScroll {
    lastGrid = page.grid ?? lastGrid
    return lastGrid
  }
  private var lastGrid: GridScroll
  var desk: Desk { page.desk }
  var grader: Grader? { grid.model.grading }

  /// Demo Mode's Gradebook. `setUp` is run in the data layer first, to give the sample class what it lacks.
  init(
    _ mac: OneMac, setUp: String = "0", width: CGFloat = 1440, height: CGFloat = 800,
    printPanel: PrintPanel = PrintPanel()
  ) async throws {
    let desk = try mac.desk()
    await desk.open()
    if desk.phase == .signIn { await desk.startDemo() }
    _ = try await desk.door.engine.call(setUp)
    page = try await GradebookWindow(desk, width: width, height: height, printPanel: printPanel)
    let page = page
    try await until { page.sheet?.rows.isEmpty == false }
    window = try #require(page.search?.window)
    try await until { page.grid != nil }
    lastGrid = try #require(page.grid)
    // The Grader puts the keyboard in a box as it opens, so it opens when no other test is typing, and `close` ends that.
    try await TypingTurn.take(window)
    window.makeFirstResponder(grid)
  }

  func close() { page.close() }

  func at(_ row: Int, _ work: String) throws -> ScoreAt {
    let shown = grid.shown
    let column = try #require(
      shown.layout.columns.firstIndex { shown.sheet.pieces[$0.piece].assessment.id.rawValue == work })
    let place = Rules.Place(row: Double(row), column: Double(column))
    guard case .score(let at)? = shown.chosen(at: place) else { throw CancellationError() }
    return at
  }

  /// Clicks a score, and waits for its Grader to be up with the keyboard in it.
  @discardableResult
  func open(_ row: Int, _ work: String) async throws -> Grader {
    let place = try #require(grid.shown.place(of: .score(at(row, work))))
    grid.reveal(place)
    let box = grid.cells.box(Int(place.row), Int(place.column))
    // To the grid itself: one sent through a window off the screen scrolls the sheet back to its start first.
    grid.mouseDown(
      with: try #require(
        NSEvent.mouseEvent(
          with: .leftMouseDown, location: grid.cells.convert(NSPoint(x: box.midX, y: box.midY), to: nil),
          modifierFlags: [], timestamp: 0, windowNumber: window.windowNumber, context: nil, eventNumber: 0,
          clickCount: 1, pressure: 1)))
    try await until { sheet?.isVisible == true && grader != nil }
    try await until { grader?.focus != nil }
    try await settle()
    return try #require(grader)
  }

  var sheet: NSWindow? { window.attachedSheet }

  /// Waits for all that was asked to be done and on screen.
  func settle() async throws {
    try await Task.sleep(for: .milliseconds(120))
    await grader?.read()
    try await Task.sleep(for: .milliseconds(60))
  }

  private static let codes: [String: (String, UInt16)] = [
    "Enter": ("\r", 36), "Tab": ("\t", 48), "Escape": ("\u{1B}", 53), "Backspace": ("\u{7F}", 51),
    "ArrowUp": ("\u{F700}", 126), "ArrowDown": ("\u{F701}", 125), "ArrowLeft": ("\u{F702}", 123),
    "ArrowRight": ("\u{F703}", 124),
  ]

  /// Presses keys one straight after another, with no wait between, as fast as a teacher ever could.
  func press(_ keys: String...) throws { try press(keys) }

  /// The same, or keys that a finger is resting on.
  func press(_ keys: [String], isHeld: Bool = false, with held: NSEvent.ModifierFlags = []) throws {
    for key in keys {
      let (typed, code) = Self.codes[key] ?? (key, 0)
      let event = NSEvent.keyEvent(
        with: .keyDown, location: .zero, modifierFlags: held, timestamp: ProcessInfo.processInfo.systemUptime,
        windowNumber: try #require(sheet).windowNumber, context: nil, characters: typed,
        charactersIgnoringModifiers: typed, isARepeat: isHeld, keyCode: code)
      NSApplication.shared.sendEvent(try #require(event))
    }
  }

  /// Clicks what has this name, as the `count`th click of a double one, and this far along it.
  func click(_ name: String, count: Int = 1, along: CGFloat = 0.5) throws {
    try click(at: place(of: name, along), count, in: try #require(sheet))
  }

  /// Clicks the slanted title that is in the middle of the Gradebook, as the `count`th click of a double one.
  func clickATitle(count: Int) throws {
    // Well up from the titles' foot, where an edge can be dragged.
    let onTitle = NSPoint(x: grid.heads.visibleRect.midX, y: grid.shown.layout.head - 40)
    try click(at: grid.heads.convert(onTitle, to: nil), count, in: window)
  }

  func click(at: NSPoint, _ count: Int, in window: NSWindow) throws {
    for type in [NSEvent.EventType.leftMouseDown, .leftMouseUp] {
      NSApplication.shared.sendEvent(try mouse(type, at: at, count, in: window))
    }
  }

  /// Drags from here, a step at a time. The button stays down when `lets` is false.
  func drag(from start: NSPoint, by steps: [NSSize], lets: Bool = true, isDown: Bool = false) throws {
    let sheet = try #require(sheet)
    var at = start
    if !isDown { NSApplication.shared.sendEvent(try mouse(.leftMouseDown, at: at, 1, in: sheet)) }
    for step in steps {
      at = NSPoint(x: at.x + step.width, y: at.y + step.height)
      NSApplication.shared.sendEvent(try mouse(.leftMouseDragged, at: at, 1, in: sheet))
    }
    if lets { NSApplication.shared.sendEvent(try mouse(.leftMouseUp, at: at, 1, in: sheet)) }
  }

  func place(of name: String, _ along: CGFloat = 0.5) throws -> NSPoint {
    let box = try #require(spoken.places[name])
    return try #require(sheet).convertPoint(fromScreen: NSPoint(x: box.minX + box.width * along, y: box.midY))
  }

  /// Whether the Grader refuses this press, as the second of a double click. For what AppKit draws: it would wait for a
  /// real mouse to come up.
  func refuses(_ count: Int, on name: String) throws -> Bool {
    try refuses(count, at: place(of: name), in: try #require(sheet))
  }
  func refuses(_ count: Int, at: NSPoint = .zero, in window: NSWindow) throws -> Bool {
    let keys = try #require(sheet?.contentView?.all(GraderKeys.KeyTaker.self).first)
    return keys.isSecondClick(try mouse(.leftMouseDown, at: at, count, in: window))
  }

  private func mouse(_ type: NSEvent.EventType, at: NSPoint, _ count: Int, in window: NSWindow) throws -> NSEvent {
    try #require(
      NSEvent.mouseEvent(
        with: type, location: at, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime,
        windowNumber: window.windowNumber, context: nil, eventNumber: 0, clickCount: count, pressure: 1))
  }

  /// Clicks a level, does what the first click of a double one does, and clicks a level again as its second. That one
  /// must pick nothing.
  func second(after first: () throws -> Void, once isDone: () throws -> Bool) async throws {
    let mark = { try await self.desk.door.readMark(try #require(self.grader).shown.cell) }
    let level = { try #require(self.grader?.shown.cards.first?.levels.first { !$0.isChosen }).spoken }
    let before = try await mark()
    try click(level())
    try await until { try await mark() != before }
    try await settle()
    try first()
    try await until { try isDone() }
    try await settle()
    let was = try await mark()
    try click(level(), count: 2)
    try await settle()
    try #require(try await mark() == was)
  }

  /// The Grader as VoiceOver reads it and presses it.
  var spoken: SpokenWindow { SpokenWindow(reading: window) }

  /// The question over the Grader.
  var question: SpokenWindow? { sheet?.attachedSheet.map { SpokenWindow(reading: $0) } }

  /// The Grader's menu with this line in it. SwiftUI writes a menu's lines as it is about to show.
  func menu(with line: String) -> NSMenu? { menuButton(with: line)?.menu }
  func menuButton(with line: String) -> NSPopUpButton? {
    let willShow = NSSelectorFromString("popUpButtonCell:willShowMenu:")
    for button in sheet?.contentView?.all(NSPopUpButton.self) ?? [] {
      _ = button.menu?.delegate?.perform(willShow, with: button.cell, with: button.menu)
      if button.menu?.lines.contains(line) == true { return button }
    }
    return nil
  }

  /// Undo or Redo in the Edit menu. It goes where AppKit sends it: to the first that takes it from the keyboard up, in
  /// the Grader and then in the window under it. False when it is grey.
  @discardableResult
  func edit(_ command: String) throws -> Bool {
    let action = Selector((command + ":"))
    let line = NSMenuItem(title: "", action: action, keyEquivalent: "")
    for window in [try #require(sheet), window] {
      var next: NSResponder? = window.firstResponder
      while let one = next {
        let helper = one.supplementalTarget(forAction: action, sender: line) as? NSObject
        if let taker = one.responds(to: action) ? one : helper {
          let isOn = (taker as? NSUserInterfaceValidations)?.validateUserInterfaceItem(line) ?? true
          if isOn { taker.perform(action, with: line) }
          return isOn
        }
        next = one.nextResponder
      }
    }
    return false
  }

  /// ⌘Z as the app hands it out: to what watches the keys, and what they leave to the Edit menu.
  func pressUndo() throws {
    let (app, edit) = (NSApplication.shared, EditMenu(self))
    let (bar, menu, was) = (NSMenu(), NSMenu(), app.mainMenu)
    bar.addItem(withTitle: "Edit", action: nil, keyEquivalent: "").submenu = menu
    menu.addItem(withTitle: "Undo", action: #selector(EditMenu.choose), keyEquivalent: "z").target = edit
    app.mainMenu = bar
    defer { app.mainMenu = was }
    let event = NSEvent.keyEvent(
      with: .keyDown, location: .zero, modifierFlags: .command, timestamp: ProcessInfo.processInfo.systemUptime,
      windowNumber: try #require(sheet).windowNumber, context: nil, characters: "z", charactersIgnoringModifiers: "z",
      isARepeat: false, keyCode: 6)
    // A menu's line doesn't keep what it calls.
    try withExtendedLifetime(edit) { app.sendEvent(try #require(event)) }
  }

  @MainActor private final class EditMenu: NSObject {
    let page: GraderInWindow
    init(_ page: GraderInWindow) { self.page = page }
    @objc func choose() { _ = try? page.edit("undo") }
  }

  /// Changes the class another way, as another device's change arrives.
  func run(_ script: String) async throws { _ = try await desk.door.engine.call(script) }

  func isClosed() async throws { try await until { sheet == nil && grader == nil } }

  /// A criterion's comment as it is stored, and the boxes ticked.
  func storedComment(_ cell: Door.Cell, _ row: Door.RowId) async throws -> String {
    let at = "'\(cell.classId.rawValue)', '\(cell.studentId.rawValue)', '\(cell.assessmentId.rawValue)'"
    return try await desk.door.engine.value(
      String.self, "getRubricCriterionComment(\(at), { id: '\(row.rawValue)' }) ?? ''") ?? ""
  }
  func storedTicks(_ cell: Door.Cell) async throws -> [String] {
    let at = "'\(cell.classId.rawValue)', '\(cell.studentId.rawValue)', '\(cell.assessmentId.rawValue)'"
    return try await desk.door.engine.value([String].self, "Array.from(getRubricCheckIds(\(at)) ?? [])") ?? []
  }

  func saved(_ row: Int, _ work: String) async throws -> Door.Mark {
    try await desk.door.readMark(at(row, work).cell)
  }
}
