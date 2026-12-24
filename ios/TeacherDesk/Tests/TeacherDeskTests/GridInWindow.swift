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
  func drawn(_ row: Int, _ column: Int) throws -> Drawn { try Drawn(grid.cells, grid.cells.box(row, column)) }
}

/// What a part of the grid draws in a box.
@MainActor
struct Drawn: Equatable {
  /// Red, green and blue in turn, 0 to 255.
  private typealias Dot = SIMD4<Int>
  private let dots: [[SIMD4<Int>]]
  /// Light or dark, as the part was drawn: a house colour is looked up the same way.
  private let appearance: NSAppearance
  /// How many pixels there are to a point.
  private let scale: Int

  nonisolated static func == (one: Drawn, other: Drawn) -> Bool { one.dots == other.dots }

  init(_ part: NSView, _ box: NSRect) throws {
    appearance = part.effectiveAppearance
    // Two dots to a point whatever screen this Mac has: the counts in the tests are of those.
    let (wide, high) = (Int(box.width.rounded(.up)) * 2, Int(box.height.rounded(.up)) * 2)
    let blank = NSBitmapImageRep(
      bitmapDataPlanes: nil, pixelsWide: wide, pixelsHigh: high, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true,
      isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)
    let screen = try #require(blank?.retagging(with: .sRGB))
    screen.size = box.size
    part.cacheDisplay(in: box, to: screen)
    scale = max(1, Int((CGFloat(screen.pixelsWide) / box.width).rounded()))
    let made = try #require(screen.converting(to: .sRGB, renderingIntent: .relativeColorimetric))
    dots = (0..<made.pixelsHigh).map { y in
      (0..<made.pixelsWide).map { x in
        var parts = [0, 0, 0, 0, 0]
        made.getPixel(&parts, atX: x, y: y)
        return Dot(parts[0], parts[1], parts[2], 0)
      }
    }
  }

  private static func isNear(_ one: Dot, _ other: Dot, _ most: Int) -> Bool {
    (0..<3).allSatisfy { abs(one[$0] - other[$0]) < most }
  }

  /// How many pixels are one of the house colours.
  func count(_ look: Color, within most: Int = 12) throws -> Int { try count(NSColor(look), within: most) }

  func count(_ look: NSColor, within most: Int = 12) throws -> Int {
    var colour: NSColor?
    appearance.performAsCurrentDrawingAppearance { colour = look.usingColorSpace(.sRGB) }
    let wanted = try #require(colour)
    let parts = [wanted.redComponent, wanted.greenComponent, wanted.blueComponent].map { Int($0 * 255) }
    return dots.joined().count { Self.isNear($0, Dot(parts[0], parts[1], parts[2], 0), most) }
  }

  /// How many colours there are that are none of these, paler or darker. Greys are of no colour.
  func strays(from looks: [Color]) throws -> Int {
    func hue(_ colour: NSColor) -> CGFloat? {
      colour.saturationComponent * colour.brightnessComponent > 0.25 ? colour.hueComponent : nil
    }
    var hues: [CGFloat] = []
    appearance.performAsCurrentDrawingAppearance {
      hues = looks.compactMap { NSColor($0).usingColorSpace(.sRGB).flatMap(hue) }
    }
    return Set(dots.joined()).count { dot in
      let parts = (0..<3).map { CGFloat(dot[$0]) / 255 }
      guard let own = hue(NSColor(srgbRed: parts[0], green: parts[1], blue: parts[2], alpha: 1)) else { return false }
      return !hues.contains { min(abs($0 - own), 1 - abs($0 - own)) < 0.04 }
    }
  }

  /// How wide the words are, in points: from the first ink to the last. Its left edge is clear of them.
  var inkWidth: CGFloat {
    let rows = dots.dropFirst(dots.count / 4).dropLast(dots.count / 4)
    guard let paper = rows.first?.dropFirst(2 * scale).first else { return 0 }
    let inked = (rows.first?.indices ?? 0..<0).filter { x in rows.contains { !Self.isNear($0[x], paper, 60) } }
    return CGFloat((inked.last ?? 0) - (inked.first ?? 0)) / CGFloat(scale)
  }

  /// How many lines of words there are: runs of rows with ink on them, inside the cell's own lines.
  var lines: Int {
    let inside = dots.dropFirst(5).dropLast(5).map { $0.dropFirst(8).dropLast(8) }
    guard let paper = inside.first?.first else { return 0 }
    let inked = inside.map { row in row.contains { !Self.isNear($0, paper, 50) } }
    return zip([false] + inked, inked).count { !$0 && $1 }
  }
}
