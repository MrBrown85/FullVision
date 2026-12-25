import AppKit
import Foundation
import SwiftUI
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The app's window with the Gradebook in it, off the screen: what is typed and clicked goes in as a teacher's would.
@MainActor
final class GradebookWindow {
  let desk: Desk
  private let window: PointedWindow
  /// The addresses its links opened.
  private(set) var opened: [URL] = []

  init(
    _ desk: Desk, width: CGFloat = 1440, height: CGFloat = 800, savePanel: SavePanel = SavePanel(),
    printPanel: PrintPanel = PrintPanel()
  ) async throws {
    self.desk = desk
    desk.place = .page(.gradebook)
    window = PointedWindow(
      contentRect: NSRect(x: -9000, y: 0, width: width, height: height), styleMask: .borderless, backing: .buffered,
      defer: false)
    window.isReleasedWhenClosed = false
    let host = NSHostingView(
      rootView: DeskWindow(desk: desk).environment(
        \.openURL,
        OpenURLAction { [weak self] url in
          self?.opened.append(url)
          return .handled
        }
      ).environment(\.savePanel, savePanel).environment(\.printPanel, printPanel)
        // With no lit screen a slide never gets past its start.
        .transaction { $0.disablesAnimations = true })
    host.sizingOptions = []
    window.contentView = host
    window.orderBack(nil)
    try await until { search != nil }
  }

  func close() {
    TypingTurn.end(window)
    window.close()
  }

  private func all<Part: NSView>(_ part: Part.Type, in view: NSView? = nil) -> [Part] {
    guard let view = view ?? window.contentView else { return [] }
    return (view as? Part).map { [$0] } ?? view.subviews.flatMap { all(part, in: $0) }
  }

  var grid: GridScroll? { all(GridScroll.self).first }
  var sheet: Rules.Sheet? { grid?.shown.sheet }
  var search: NSTextField? { all(NSTextField.self).first { $0.placeholderString == Rules.GradebookLabels.search } }
  /// The student list.
  var names: NSTableView? { all(NSTableView.self).first { $0.convert($0.bounds, to: nil).minX < 250 } }
  /// The class picker, over the student list.
  var picker: NSPopUpButton? { all(NSPopUpButton.self).first { $0.convert($0.bounds, to: nil).minX < 250 } }
  private var views: NSSegmentedControl? { all(NSSegmentedControl.self).first { $0.label(forSegment: 0) == "Scores" } }
  func show(_ view: Rules.View) {
    views?.selectedSegment = view == .scores ? 0 : 1
    views?.sendAction(views?.action, to: views?.target)
  }

  /// Puts the keyboard in the search box, when no other window has it.
  func goToSearch() async throws {
    try await TypingTurn.take(window)
    window.makeFirstResponder(search)
  }
  var isSearching: Bool { search?.currentEditor().map { $0 === window.firstResponder } ?? false }

  /// A key as the keyboard sends it, to whatever the keyboard is in.
  func press(_ typed: String, code: UInt16 = 0, shift: Bool = false, in other: NSWindow? = nil) throws {
    let window = other ?? window
    window.sendEvent(try key(typed, code, shift, in: window))
  }

  /// Return, once the button it presses can be pressed.
  func pressReturn(in box: NSWindow, sourceLocation: SourceLocation = #_sourceLocation) async throws {
    let key = try key("\r", 36, false, in: box)
    try await until(sourceLocation: sourceLocation) { box.performKeyEquivalent(with: key) }
  }

  private func key(_ typed: String, _ code: UInt16, _ shift: Bool, in window: NSWindow) throws -> NSEvent {
    let event = NSEvent.keyEvent(
      with: .keyDown, location: .zero, modifierFlags: shift ? .shift : [],
      timestamp: ProcessInfo.processInfo.systemUptime,
      windowNumber: window.windowNumber, context: nil, characters: typed, charactersIgnoringModifiers: typed,
      isARepeat: false, keyCode: code)
    return try #require(event)
  }

  func write(_ text: String) async throws {
    try await goToSearch()
    (search?.currentEditor() as? NSTextView)?.insertText(
      text, replacementRange: NSRange(location: NSNotFound, length: 0))
  }

  func click(_ at: NSPoint, in other: NSWindow? = nil) throws {
    let window = other ?? window
    // A click on words being typed waits for the mouse to come up, and it never would.
    try #require(!(window.contentView?.hitTest(at) is NSText))
    for kind in [NSEvent.EventType.leftMouseDown, .leftMouseUp] {
      let event = NSEvent.mouseEvent(
        with: kind, location: at, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime,
        windowNumber: window.windowNumber, context: nil, eventNumber: 0, clickCount: 1, pressure: 1)
      window.sendEvent(try #require(event))
    }
  }

  /// A press on a row of the student list. The mouse has come up before it goes down: a list waits for that inside the press.
  func press(row: Int) throws {
    let list = try #require(names)
    let at = list.convert(list.rect(ofRow: row), to: nil)
    let events = try [NSEvent.EventType.leftMouseUp, .leftMouseDown].map { kind in
      try #require(
        NSEvent.mouseEvent(
          with: kind, location: NSPoint(x: at.midX, y: at.midY), modifierFlags: [],
          timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber, context: nil,
          eventNumber: 0, clickCount: 1, pressure: 1))
    }
    NSApplication.shared.postEvent(events[0], atStart: true)
    window.sendEvent(events[1])
  }

  /// Every button right of the student list. SwiftUI draws them, so each is found by the ring it would have with the
  /// keyboard on it.
  private var rings: [NSRect] {
    guard let content = window.contentView else { return [] }
    return rings(content).map { $0.convert($0.bounds, to: nil) }.filter { $0.minX > 250 }
  }
  private var buttons: [NSPoint] {
    rings.map { NSPoint(x: $0.midX, y: $0.midY) }.sorted { $0.x < $1.x }
  }
  /// The Filter button, just right of the search box.
  var filter: NSRect? { rings.first { abs($0.midY - bar.midY) < 12 && (0..<20).contains($0.minX - bar.maxX) } }
  /// The toolbar's own buttons, a line at a time: Show's, then + New Assessment.
  var buttonsInBar: [NSRect] {
    let top = grid.map { $0.convert($0.bounds, to: nil).maxY } ?? 0
    return rings.filter { $0.minY > top && !bar.contains($0) && $0 != filter }
      .sorted { abs($0.midY - $1.midY) > 12 ? $0.midY > $1.midY : $0.minX < $1.minX }
  }
  var viewsAndSearch: [NSRect] { [views, search].compactMap { $0 }.map { $0.convert($0.bounds, to: nil) } }
  private var bar: NSRect { search.map { $0.convert($0.bounds, to: nil) } ?? .zero }
  var buttonsInPage: [NSPoint] { buttons.filter { $0.y < bar.minY } }

  /// Clicks a button of the toolbar, by its place after the search box.
  func pressInBar(_ index: Int) throws {
    let button = try #require(buttonsInBar.dropFirst(index).first)
    try click(NSPoint(x: button.midX, y: button.midY))
  }

  /// Clicks the button inside the search box.
  func pressInSearch() throws {
    let inside = buttons.first { bar.contains($0) }
    try click(try #require(inside))
  }

  private func rings(_ view: NSView) -> [NSView] {
    ("\(type(of: view))" == "_FocusRingView" ? [view] : []) + view.subviews.flatMap(rings)
  }
}

extension GradebookWindow {
  /// Rests the pointer on a button of the toolbar, by its place after Filter, or takes it off the page.
  func rest(on index: Int?) throws {
    let button = buttonsInBar[index ?? 0]
    let at = NSPoint(x: button.midX, y: button.midY)
    let page = try #require(window.contentView?.hitTest(at))
    window.pointer = index == nil ? .zero : at
    for area in page.trackingAreas {
      let crosses = NSEvent.enterExitEvent(
        with: index == nil ? .mouseExited : .mouseEntered, location: window.pointer, modifierFlags: [],
        timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber, context: nil,
        eventNumber: 0, trackingNumber: Int(bitPattern: ObjectIdentifier(area)), userData: nil)
      if index == nil {
        page.mouseExited(with: try #require(crosses))
      } else {
        page.mouseEntered(with: try #require(crosses))
      }
    }
  }

  /// The chips on screen: between Show and + New Assessment.
  var chips: [NSRect] { buttonsInBar.dropFirst(sheet?.shows.count ?? 0).dropLast() }

  func resize(to width: CGFloat) {
    window.setContentSize(NSSize(width: width, height: 800))
    window.layoutIfNeeded()
  }

  /// The window and the panel, on the screen: where a popover goes depends on where the screen ends.
  func onScreen() -> NSRect {
    window.setFrameOrigin(NSScreen.main?.visibleFrame.origin ?? .zero)
    return window.frame
  }

  /// The lines of ⋯, just left of + New Assessment. SwiftUI writes them when the Mac says the menu is about to show, so
  /// this says so and leaves it shut.
  func openMore() -> NSMenu? {
    let button = all(NSPopUpButton.self).first { button in
      let at = button.convert(button.bounds, to: nil)
      return abs(at.midY - (buttonsInBar.last?.midY ?? 0)) < 12 && at.minX > 250
    }
    let willShow = NSSelectorFromString("popUpButtonCell:willShowMenu:")
    guard let menu = button?.menu, let writer = menu.delegate, writer.responds(to: willShow) else { return nil }
    writer.perform(willShow, with: button?.cell, with: menu)
    return menu
  }

  /// The Print Grades box, opened from ⋯.
  func openPrintGrades(sourceLocation: SourceLocation = #_sourceLocation) async throws -> NSWindow {
    let menu = try #require(openMore())
    try await until(sourceLocation: sourceLocation) { menu.items.count > 1 }
    menu.performActionForItem(at: 1)
    try await until(sourceLocation: sourceLocation) { printedPage != nil }
    return try #require(printBox)
  }
  var printBox: NSWindow? { window.attachedSheet }
  var printedPage: PageView? { all(PageView.self, in: printBox?.contentView).first }

  /// The Filter panel, while it is open.
  var panel: FilterPanelOpen? {
    let popovers = window.childWindows?.filter { "\(type(of: $0))".contains("Popover") && $0.isVisible } ?? []
    return popovers.first.map { FilterPanelOpen(page: self, window: $0) }
  }

  func openFilter() async throws -> FilterPanelOpen {
    let button = try #require(filter)
    let opens = NotificationCenter.default.addObserver(
      forName: NSPopover.willShowNotification, object: nil, queue: nil
    ) { note in
      nonisolated(unsafe) let popover = note.object as? NSPopover
      // Whoever is using this Mac would shut it with a click anywhere, as a teacher does.
      MainActor.assumeIsolated { popover?.behavior = .applicationDefined }
    }
    defer { NotificationCenter.default.removeObserver(opens) }
    try click(NSPoint(x: button.midX, y: button.midY))
    try await until { panel?.clear != nil }
    return try #require(panel)
  }

  /// A point in the grid's corner, so far from its left (or, below 0, its right) and up from its foot (or its top).
  private func inCorner(_ x: CGFloat, _ up: CGFloat) throws -> NSPoint {
    let corner = try #require(grid?.corner)
    let (wide, high) = (corner.bounds.width, corner.bounds.height)
    let fromFoot = up < 0 ? high + up : up
    return corner.convert(NSPoint(x: x < 0 ? wide + x : x, y: corner.isFlipped ? high - fromFoot : fromFoot), to: nil)
  }

  func sortByStudent() throws -> NSPoint { try inCorner(40, 24) }
  func sortByOverall() throws -> NSPoint { try inCorner(-34, 17) }
  func newestFirst() throws -> NSPoint { try inCorner(50, -20) }
}

/// A window that is told where the pointer is: SwiftUI asks its window, and the Mac's own pointer is elsewhere.
final class PointedWindow: TestWindow {
  var pointer = NSPoint.zero
  override var mouseLocationOutsideOfEventStream: NSPoint { pointer }
}

/// The class the stand-in server knows, changed for one test.
@MainActor
struct OneClassChanged {
  var course: [String: Any]
  var book: [String: Any]
  var map: [String: Any]
  private var bundle: [String: Any]

  init() throws {
    let data = try Data(contentsOf: OneMac.pack.appending(path: "answers.json"))
    let answers = try #require(JSONSerialization.jsonObject(with: data) as? [String: Any])
    bundle = try #require(answers["get_class_bundle"] as? [String: Any])
    book = try #require(bundle["gradebook"] as? [String: Any])
    course = try #require(book["course"] as? [String: Any])
    map = try #require(bundle["learning_map"] as? [String: Any])
  }

  func list(_ name: String) -> [[String: Any]] { book[name] as? [[String: Any]] ?? [] }

  /// Serves it, beside any `others` the teacher has.
  func serve(_ mac: OneMac, others: [[String: Any]] = []) {
    var (served, book) = (bundle, book)
    book["course"] = course
    (served["gradebook"], served["learning_map"]) = (book, map)
    mac.server.answer("get_class_bundle", served)
    mac.server.answer("list_teacher_courses", [course] + others)
  }

  /// The changed class, read by a Mac of its own.
  static func read(_ one: OneClassChanged) async throws -> (Desk, GradebookModel) {
    let mac = try OneMac()
    one.serve(mac)
    let desk = try await mac.signedIn()
    let model = GradebookModel(desk)
    model.room = 1200
    await model.read()
    return (desk, model)
  }

  /// Another class of the teacher's, by its last digit.
  func another(_ digit: Int, _ name: String, archived: Bool = false) -> [String: Any] {
    course.merging([
      "id": "e0000000-0000-4000-8000-00000000000\(digit)", "name": name, "is_archived": archived,
    ]) { $1 }
  }
}
