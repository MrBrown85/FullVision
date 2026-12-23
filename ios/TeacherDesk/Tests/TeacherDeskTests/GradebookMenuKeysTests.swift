import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The keys of the menus on a score and a name, in one of Apple's menus that is really open (docs/plans/gradebook-parity.md,
/// K5 to K7). Only with `FV_MENUS` set, and in a run of its own: once a menu has been open, the next event to reach the app
/// stops the loop the tests run in, and a run cut short like that looks passed.
/// `FV_MENUS=1 swift test --package-path ios/TeacherDesk --scratch-path ios/build/TeacherDesk --filter GradebookMenuKeysTests`
@MainActor
struct GradebookMenuKeysTests {
  // The arrows, Home and End move, Return picks, → and ← open and close a list, Escape or a click closes the menu and does
  // nothing else, and it stays on the screen.
  @Test(.enabled(if: ProcessInfo.processInfo.environment["FV_MENUS"] != nil))
  func theMenusTakeTheMacsKeys() async throws {
    let page = try await GridInWindow(try OneMac())
    let (grid, window) = (page.grid, try #require(page.grid.window))
    let keys = MenuKeys(window)
    let place = Rules.Place(row: 1, column: Double(try page.column("sci8q12")))
    let (cell, name) = (
      await grid.menus.cell(try page.score(place)), await grid.menus.name(page.sheet.rows[1].student.id)
    )
    let lines = cell.groups.joined().map(\.name)
    var chosen: [String] = []
    func open(_ menu: MenuAsked, at: NSPoint = NSPoint(x: 600, y: 350)) -> () -> Void {
      { grid.popUp(menu, at: at) { chosen.append($0) } }
    }
    try keys.press("Down", "Down", "End", "Home", "Down", "Return", open: open(cell))
    #expect(Array(keys.lit.prefix(6)) == ["", lines[0], lines[1], try #require(lines.last), lines[0], lines[1]])
    #expect(chosen == [cell.groups.joined().map(\.id)[1]])
    #expect(window.firstResponder === grid)
    try keys.press("End", "Up", "Right", "Down", "Left", "Down", "Escape", open: open(name))
    #expect(
      Array(keys.lit.prefix(5)) == ["", "Clear", "Excuse", "Excuse > Blank Cells", "Excuse > Blank and Missing Cells"])
    #expect(keys.lit.dropFirst(5).contains("Clear"))
    #expect(chosen.count == 1 && window.firstResponder === grid)
    // A click on a score that closes the menu chooses no cell.
    var pressed = 0
    grid.onChoose = { _ in pressed += 1 }
    window.orderBack(nil)
    defer { window.orderOut(nil) }
    try keys.press(click: NSPoint(x: 700, y: 100), open: open(cell))
    #expect(chosen.count == 1 && pressed == 0)
    let screen = try #require(window.screen?.frame)
    window.setFrameOrigin(NSPoint(x: screen.maxX - 700, y: screen.minY))
    try keys.press("Escape", open: open(name, at: NSPoint(x: 690, y: 10)))
    #expect(!keys.frame.isEmpty && screen.contains(keys.frame))
  }
}

/// One of Apple's menus while it is open, given keys and clicks as a teacher would. A menu waits in a loop of its own, so
/// a timer hands it each one in turn.
@MainActor
final class MenuKeys: NSObject {
  private let window: NSWindow
  private var left: [NSEvent] = []
  private var menu: NSMenu?
  private var ticks = 0
  private var opens: (() -> Void)?
  /// The line lit before each key went in, with the one lit in the list beside it: "Mark Missing > All Blank Cells".
  private(set) var lit: [String] = []
  /// Where the menu was on the screen.
  private(set) var frame = NSRect.zero

  private static let codes: [String: (String, UInt16)] = [
    "Down": ("\u{F701}", 125), "Up": ("\u{F700}", 126), "Right": ("\u{F703}", 124), "Left": ("\u{F702}", 123),
    "Home": ("\u{F729}", 115), "End": ("\u{F72B}", 119), "Return": ("\r", 36), "Space": (" ", 49),
    "Escape": ("\u{1B}", 53),
  ]

  init(_ window: NSWindow) { self.window = window }

  private func event(_ kind: NSEvent.EventType, _ key: (String, UInt16)) -> NSEvent? {
    NSEvent.keyEvent(
      with: kind, location: .zero, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime,
      windowNumber: window.windowNumber, context: nil, characters: key.0, charactersIgnoringModifiers: key.0,
      isARepeat: false, keyCode: key.1)
  }

  private func event(_ kind: NSEvent.EventType, _ at: NSPoint) -> NSEvent? {
    NSEvent.mouseEvent(
      with: kind, location: at, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime,
      windowNumber: window.windowNumber, context: nil, eventNumber: 0, clickCount: 1, pressure: 1)
  }

  /// Opens a menu, presses each key in turn or clicks at a point outside it, and comes back once it has closed.
  func press(_ keys: String..., click: NSPoint? = nil, open: @escaping () -> Void) throws {
    (menu, ticks, lit) = (nil, 0, [])
    left = try keys.flatMap { key in
      let code = try #require(Self.codes[key])
      return [event(.keyDown, code), event(.keyUp, code)].compactMap { $0 }
    }
    if let click { left += [event(.leftMouseDown, click), event(.leftMouseUp, click)].compactMap { $0 } }
    let opened = NSMenu.didBeginTrackingNotification
    let watch = NotificationCenter.default.addObserver(forName: opened, object: nil, queue: nil) { [weak self] notice in
      nonisolated(unsafe) let opened = notice.object as? NSMenu
      MainActor.assumeIsolated { self?.menu = self?.menu ?? opened }
    }
    let timer = Timer(timeInterval: 0.1, target: self, selector: #selector(tick), userInfo: nil, repeats: true)
    RunLoop.main.add(timer, forMode: .common)
    defer {
      timer.invalidate()
      NotificationCenter.default.removeObserver(watch)
    }
    // As a menu closes it stops the loop it was opened from. That must not be the one the tests run in, which would end
    // the whole run and look passed: so it is opened from a loop of its own.
    opens = open
    perform(#selector(begin), with: nil, afterDelay: 0)
    while opens != nil { RunLoop.main.run(mode: .default, before: Date(timeIntervalSinceNow: 0.1)) }
    #expect(menu != nil)
    #expect(left.isEmpty)
  }

  @objc private func begin() {
    opens?()
    opens = nil
  }

  @objc private func tick() {
    guard let menu else { return }
    ticks += 1
    // Not left open whatever happens.
    if ticks > 40 { return menu.cancelTracking() }
    frame = NSApp.windows.first { "\(type(of: $0))".contains("Menu") && $0.isVisible }?.frame ?? frame
    let line = menu.highlightedItem
    let inList = line?.submenu?.highlightedItem.map { " > \($0.title)" } ?? ""
    lit.append((line?.title ?? "") + inList)
    for event in left.prefix(2) { NSApp.postEvent(event, atStart: false) }
    left = Array(left.dropFirst(2))
  }
}
