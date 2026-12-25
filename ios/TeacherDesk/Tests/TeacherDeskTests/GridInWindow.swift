import AppKit
import Foundation
import SwiftUI
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The Gradebook's grid in a window, worked by the keys and clicks a teacher gives it.
@MainActor
final class GridInWindow {
  let page: GradebookOpened
  let grid: GridScroll
  private let window: NSWindow
  var model: GradebookModel { page.model }
  var desk: Desk { page.desk }
  var sheet: Rules.Sheet { page.shown.sheet }

  /// `setUp` is run in the data layer first, to give the sample class what it lacks.
  init(_ mac: OneMac, _ view: Rules.View = .scores, setUp: String = "0") async throws {
    page = try await .open(mac, view)
    _ = try await page.desk.door.engine.call(setUp)
    await page.model.read()
    grid = GridScroll(page.shown, page.model, corner: NSView())
    grid.appearance = NSAppearance(named: .aqua)
    window = NSWindow(
      contentRect: NSRect(x: 0, y: 0, width: 1200, height: 700), styleMask: .titled, backing: .buffered, defer: false)
    window.isReleasedWhenClosed = false
    window.contentView = grid
    window.layoutIfNeeded()
    window.makeFirstResponder(grid)
  }

  /// Runs something in the data layer, as another screen would, and shows what came of it.
  func run(_ script: String) async throws {
    _ = try await desk.door.engine.call(script)
    try await settle()
  }

  /// Waits for the page to finish, reads the class again as the app does at each change, and shows it. A Grader on its way
  /// was asked for after the key that opens it, so it comes after a wait begun with that key.
  func settle() async throws {
    repeat {
      await withCheckedContinuation { done in model.inTurn { done.resume() } }
    } while grid.isBusy || model.early != nil
    await model.read()
    grid.show(page.shown, over: model.over)
  }

  private static let codes: [String: (String, UInt16)] = [
    "Enter": ("\r", 36), "Tab": ("\t", 48), "Escape": ("\u{1B}", 53), "Backspace": ("\u{7F}", 51),
    "ArrowUp": ("\u{F700}", 126), "ArrowDown": ("\u{F701}", 125), "ArrowLeft": ("\u{F702}", 123),
    "ArrowRight": ("\u{F703}", 124), "Home": ("\u{F729}", 115), "End": ("\u{F72B}", 119),
  ]

  /// Presses keys one after another, each once the last has been answered. They go wherever the keyboard is.
  func press(_ keys: String..., shift: Bool = false) async throws {
    for key in keys {
      try send(key, shift: shift)
      try await settle()
    }
  }

  private func send(_ key: String, shift: Bool = false) throws {
    var (typed, code) = Self.codes[key] ?? (key, 0)
    if shift, key == "Tab" { typed = "\u{19}" }
    let event = try #require(
      NSEvent.keyEvent(
        with: .keyDown, location: .zero, modifierFlags: shift ? .shift : [], timestamp: 0,
        windowNumber: window.windowNumber, context: nil, characters: typed,
        charactersIgnoringModifiers: typed, isARepeat: false, keyCode: code))
    window.sendEvent(event)
  }

  /// Presses keys and then ⌘Z with no wait between. The Edit menu gives ⌘Z only where Undo is on.
  func pressThenUndo(_ keys: [String]) async throws {
    for key in keys { try send(key) }
    let undo = NSMenuItem(title: "", action: #selector(GridScroll.undo(_:)), keyEquivalent: "")
    if grid.validateUserInterfaceItem(undo) { grid.undo(undo) }
    try await settle()
  }

  /// Two come one straight after the other, however busy the Mac is.
  func click(at point: NSPoint, in part: NSView, count: Int = 1) async throws {
    for click in 1...count {
      grid.mouseDown(
        with: try #require(
          NSEvent.mouseEvent(
            with: .leftMouseDown, location: part.convert(point, to: nil), modifierFlags: [], timestamp: 0,
            windowNumber: window.windowNumber, context: nil, eventNumber: 0, clickCount: click, pressure: 1)))
    }
    try await settle()
  }

  /// Goes to a score as the arrow keys do: a click opens the Grader on it. A box left open is saved.
  func choose(_ row: Int, _ column: Int) async throws {
    window.makeFirstResponder(grid)
    grid.choose(Rules.Place(row: Double(row), column: Double(column)))
    grid.answer()
    try await settle()
  }

  /// Clicks a score, brought on screen first.
  func click(_ row: Int, _ column: Int) async throws {
    grid.reveal(Rules.Place(row: Double(row), column: Double(column)))
    let box = grid.cells.box(row, column)
    try await click(at: NSPoint(x: box.midX, y: box.midY), in: grid.cells)
  }

  /// A right-click, or a click with Control held, on whatever is there: a window off the screen passes on no clicks.
  func menuClick(at point: NSPoint, in part: NSView, control: Bool = false) throws {
    let location = part.convert(point, to: nil)
    let event = try #require(
      NSEvent.mouseEvent(
        with: control ? .leftMouseDown : .rightMouseDown, location: location,
        modifierFlags: control ? .control : [], timestamp: 0, windowNumber: window.windowNumber, context: nil,
        eventNumber: 0, clickCount: 1, pressure: 1))
    let under = try #require(window.contentView?.superview?.hitTest(location))
    if control { under.mouseDown(with: event) } else { under.rightMouseDown(with: event) }
  }

  /// Sends a menu's action where the keyboard is, as ⌘Z does.
  func menuUndo() async throws { try await edit(#selector(GridScroll.undo(_:))) }
  func menuRedo() async throws { try await edit(#selector(GridScroll.redo(_:))) }

  private func edit(_ action: Selector) async throws {
    #expect(window.firstResponder?.tryToPerform(action, with: nil) == true)
    try await settle()
  }

  func column(_ id: String) throws -> Int {
    try #require(page.shown.layout.columns.firstIndex { sheet.pieces[$0.piece].assessment.id.rawValue == id })
  }
  func row(_ name: String) throws -> Int {
    try #require(sheet.rows.firstIndex { $0.student.name.hasPrefix(name + " ") })
  }
  func score(_ place: Rules.Place) throws -> ScoreAt {
    guard case .score(let score) = try #require(page.shown.chosen(at: place)) else { throw CancellationError() }
    return score
  }
  func work(_ column: Int) throws -> Rules.Work { try #require(page.shown.work(under: column)) }
  func mark(_ row: Int, _ column: Int) -> Rules.SheetMark {
    sheet.rows[row].marks[page.shown.layout.columns[column].piece]
  }
  func saved(_ row: Int, _ column: Int) async throws -> Door.Mark {
    try await desk.door.readMark(page.cell(row, column))
  }
}
