import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Class Settings pressed and typed in as a teacher does.
extension PageInWindow {
  /// Class Settings on one tab of the sample class.
  static func settings(_ mac: OneMac, _ tab: String, setUp: String? = nil) async throws -> PageInWindow {
    let desk = try await demoDesk(mac, setUp: setUp)
    return PageInWindow(desk, at: .classSettings(try #require(desk.classId), tab: tab))
  }

  var classId: Door.ClassId {
    get throws {
      guard case .classSettings(let id, _) = desk.place else { throw CancellationError() }
      return id
    }
  }

  private func all<Part: NSView>(_ part: Part.Type) -> [Part] { spoken.front.contentView?.all(part) ?? [] }

  /// A text box, by its name.
  func field(_ name: String) -> NSTextField? {
    let boxes = all(NSTextField.self).filter(\.isEditable)
    if let box = boxes.first(where: { $0.accessibilityLabel() == name || $0.placeholderString == name }) { return box }
    // SwiftUI keeps the name on a part of its own, in the same place.
    let places = spoken.places(of: name)
    return boxes.first { box in places.contains { $0.contains(center(of: box)) } }
  }

  private func center(of box: NSTextField) -> NSPoint {
    let place = box.window?.convertToScreen(box.convert(box.bounds, to: nil)) ?? .zero
    return NSPoint(x: place.midX, y: place.midY)
  }

  /// Whether the keyboard is in the box of this name.
  func isTyping(in name: String) -> Bool {
    field(name)?.currentEditor().map { $0 === spoken.front.firstResponder } == true
  }

  /// Types in place of what is in a box. No other test types until this page is closed.
  func type(_ words: String, into name: String) async throws {
    let window = spoken.front
    try await TypingTurn.take(window)
    var box: NSTextField?
    try await until {
      box = field(name)
      return box != nil
    }
    window.makeFirstResponder(box)
    let editor = try #require(box?.currentEditor() as? NSTextView)
    editor.insertText(words, replacementRange: NSRange(location: 0, length: editor.string.utf16.count))
  }

  /// Picks one part of a row of choices.
  func pick(_ choice: String) throws {
    for row in all(NSSegmentedControl.self) {
      guard let at = (0..<row.segmentCount).first(where: { row.label(forSegment: $0) == choice }) else { continue }
      row.selectedSegment = at
      row.sendAction(row.action, to: row.target)
      return
    }
    Issue.record("There is no \(choice) in \(all(NSSegmentedControl.self).map { $0.label(forSegment: 0) ?? "" })")
  }

  /// Chooses a line from the first menu that has it.
  func choose(_ line: String, at place: Int = 0) throws {
    let willShow = NSSelectorFromString("popUpButtonCell:willShowMenu:")
    var left = place
    for button in all(NSPopUpButton.self) {
      _ = button.menu?.delegate?.perform(willShow, with: button.cell, with: button.menu)
      guard button.menu?.lines.contains(line) == true else { continue }
      if left == 0 { return button.menu?.choose(line) ?? () }
      left -= 1
    }
    Issue.record("No menu has \(line)")
  }

  /// Answers the question over the page, once it asks.
  func answer(_ yes: String) async throws {
    try await until { spoken.front !== spoken.window && spoken.canPress(yes) }
    try spoken.press(yes)
    try await until { spoken.front === spoken.window }
  }
}
