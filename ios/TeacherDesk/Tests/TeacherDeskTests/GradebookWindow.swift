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

  init(_ desk: Desk) async throws {
    self.desk = desk
    desk.place = .page(.gradebook)
    window = NSWindow(
      contentRect: NSRect(x: -9000, y: 0, width: 1440, height: 800), styleMask: .borderless, backing: .buffered,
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

  func close() { window.close() }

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

  func write(_ text: String) throws {
    let search = try #require(search)
    window.makeFirstResponder(search)
    (search.currentEditor() as? NSTextView)?.insertText(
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

  /// The middle of every button right of the student list. SwiftUI draws them, so each is found by the ring it would
  /// have with the keyboard on it.
  private var buttons: [NSPoint] {
    guard let content = window.contentView else { return [] }
    return rings(content).map { $0.convert($0.bounds, to: nil) }.filter { $0.minX > 250 }
      .map { NSPoint(x: $0.midX, y: $0.midY) }.sorted { $0.x < $1.x }
  }
  private var bar: NSRect { search.map { $0.convert($0.bounds, to: nil) } ?? .zero }
  var buttonsInPage: [NSPoint] { buttons.filter { $0.y < bar.minY } }

  /// Clicks a button of the toolbar, by its place after the search box.
  func pressInBar(_ index: Int) throws {
    let inBar = buttons.filter { $0.x > bar.maxX && abs($0.y - bar.midY) < 12 }
    try click(try #require(inBar.dropFirst(index).first))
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

/// What is drawn: the colours in a part of a view.
@MainActor
enum Drawn {
  static func rep(_ view: NSView, _ box: NSRect) throws -> NSBitmapImageRep {
    let rep = try #require(view.bitmapImageRepForCachingDisplay(in: box))
    view.cacheDisplay(in: box, to: rep)
    return rep
  }

  static func picture(_ view: NSView, _ box: NSRect) throws -> Data {
    try #require(rep(view, box).tiffRepresentation)
  }

  static func has(_ view: NSView, _ box: NSRect, _ colour: NSColor) throws -> Bool {
    let rep = try rep(view, box)
    var wanted = [CGFloat](repeating: 0, count: 4)
    view.effectiveAppearance.performAsCurrentDrawingAppearance {
      colour.usingColorSpace(.sRGB)?.getComponents(&wanted)
    }
    for x in 0..<rep.pixelsWide {
      for y in 0..<rep.pixelsHigh {
        guard let at = rep.colorAt(x: x, y: y)?.usingColorSpace(.sRGB) else { continue }
        let found = [at.redComponent, at.greenComponent, at.blueComponent]
        if zip(found, wanted).allSatisfy({ abs($0 - $1) < 0.04 }) { return true }
      }
    }
    return false
  }
}
