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
  private let window: NSWindow
  /// The addresses its links opened.
  private(set) var opened: [URL] = []
  /// The window whose search box a test types in.
  private static var typedIn: NSWindow?

  init(_ desk: Desk, width: CGFloat = 1440, height: CGFloat = 800) async throws {
    self.desk = desk
    desk.place = .page(.gradebook)
    window = NSWindow(
      contentRect: NSRect(x: -9000, y: 0, width: width, height: height), styleMask: .borderless, backing: .buffered,
      defer: false)
    window.isReleasedWhenClosed = false
    let host = NSHostingView(
      rootView: DeskWindow(desk: desk).environment(
        \.openURL,
        OpenURLAction { [weak self] url in
          self?.opened.append(url)
          return .handled
        }))
    host.sizingOptions = []
    window.contentView = host
    window.orderBack(nil)
    try await until { search != nil }
  }

  func close() {
    if Self.typedIn === window { Self.typedIn = nil }
    window.close()
  }

  private func all<Part: NSView>(_ part: Part.Type, in view: NSView? = nil) -> [Part] {
    guard let view = view ?? window.contentView else { return [] }
    return (view as? Part).map { [$0] } ?? view.subviews.flatMap { all(part, in: $0) }
  }

  var grid: GridScroll? { all(GridScroll.self).first }
  var sheet: Rules.Sheet? { grid?.shown.sheet }
  var search: NSTextField? { all(NSTextField.self).first { $0.placeholderString == Rules.GradebookLabels.search } }
  var picker: NSPopUpButton? { all(NSPopUpButton.self).first }
  private var views: NSSegmentedControl? { all(NSSegmentedControl.self).first { $0.label(forSegment: 0) == "Scores" } }
  func show(_ view: Rules.View) {
    views?.selectedSegment = view == .scores ? 0 : 1
    views?.sendAction(views?.action, to: views?.target)
  }

  /// Puts the keyboard in the search box. One window at a time: SwiftUI has one editor for every text box in the app, so
  /// a box typed in takes it from every other window's.
  func goToSearch() async throws {
    while let other = Self.typedIn, other !== window { try await Task.sleep(for: .milliseconds(20)) }
    Self.typedIn = window
    window.makeFirstResponder(search)
  }
  var isSearching: Bool { search?.currentEditor().map { $0 === window.firstResponder } ?? false }

  /// A key as the keyboard sends it, to whatever the keyboard is in.
  func press(_ typed: String, code: UInt16 = 0, shift: Bool = false) throws {
    let event = NSEvent.keyEvent(
      with: .keyDown, location: .zero, modifierFlags: shift ? .shift : [],
      timestamp: ProcessInfo.processInfo.systemUptime,
      windowNumber: window.windowNumber, context: nil, characters: typed, charactersIgnoringModifiers: typed,
      isARepeat: false, keyCode: code)
    window.sendEvent(try #require(event))
  }

  func write(_ text: String) async throws {
    try await goToSearch()
    (search?.currentEditor() as? NSTextView)?.insertText(
      text, replacementRange: NSRange(location: NSNotFound, length: 0))
  }

  func click(_ at: NSPoint) throws {
    // A click on words being typed waits for the mouse to come up, and it never would.
    try #require(!(window.contentView?.hitTest(at) is NSText))
    for kind in [NSEvent.EventType.leftMouseDown, .leftMouseUp] {
      let event = NSEvent.mouseEvent(
        with: kind, location: at, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime,
        windowNumber: window.windowNumber, context: nil, eventNumber: 0, clickCount: 1, pressure: 1)
      window.sendEvent(try #require(event))
    }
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
  /// The toolbar's own buttons, a line at a time: Show's, then + New Assessment.
  var buttonsInBar: [NSRect] {
    let top = grid.map { $0.convert($0.bounds, to: nil).maxY } ?? 0
    return rings.filter { $0.minY > top && !bar.contains($0) }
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

/// The class the stand-in server knows, changed for one test.
@MainActor
struct OneClassChanged {
  var course: [String: Any]
  var book: [String: Any]
  private var bundle: [String: Any]

  init() throws {
    let data = try Data(contentsOf: OneMac.pack.appending(path: "answers.json"))
    let answers = try #require(JSONSerialization.jsonObject(with: data) as? [String: Any])
    bundle = try #require(answers["get_class_bundle"] as? [String: Any])
    book = try #require(bundle["gradebook"] as? [String: Any])
    course = try #require(book["course"] as? [String: Any])
  }

  func list(_ name: String) -> [[String: Any]] { book[name] as? [[String: Any]] ?? [] }

  /// Serves it, beside any `others` the teacher has.
  func serve(_ mac: OneMac, others: [[String: Any]] = []) {
    var (served, book) = (bundle, book)
    book["course"] = course
    served["gradebook"] = book
    mac.server.answer("get_class_bundle", served)
    mac.server.answer("list_teacher_courses", [course] + others)
  }

  /// The changed class, read by a Mac of its own.
  static func read(_ one: OneClassChanged) async throws -> (Desk, GradebookModel) {
    let mac = try OneMac()
    one.serve(mac)
    let desk = try await mac.signedIn()
    let model = GradebookModel()
    model.room = 1200
    await model.read(desk)
    return (desk, model)
  }

  /// Another class of the teacher's, by its last digit.
  func another(_ digit: Int, _ name: String, archived: Bool = false) -> [String: Any] {
    course.merging([
      "id": "e0000000-0000-4000-8000-00000000000\(digit)", "name": name, "is_archived": archived,
    ]) { $1 }
  }
}
