import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The Filter panel on screen, worked as a teacher works it: its boxes and chevrons are pressed, and keys go to it.
@MainActor
struct FilterPanelOpen {
  let page: GradebookWindow
  let window: NSWindow

  /// A box, as it is ticked.
  enum Tick { case all, some, none }

  private func all<Part: NSView>(_ part: Part.Type, in view: NSView?) -> [Part] {
    guard let view else { return [] }
    return (view as? Part).map { [$0] } ?? view.subviews.flatMap { all(part, in: $0) }
  }

  var list: NSOutlineView? { all(NSOutlineView.self, in: window.contentView).first }

  /// Clear Filters, which SwiftUI draws: found by the ring it would have with the keyboard on it.
  var clear: NSRect? {
    func rings(_ view: NSView) -> [NSView] {
      ("\(type(of: view))" == "_FocusRingView" ? [view] : []) + view.subviews.flatMap(rings)
    }
    return window.contentView.flatMap { rings($0).first }.map { $0.convert($0.bounds, to: nil) }
  }

  func pressClear() throws {
    let box = try #require(clear)
    try page.click(NSPoint(x: box.midX, y: box.midY), in: window)
  }

  /// How many boxes there are under each heading, down the panel.
  var lists: [Int] {
    guard let list else { return [] }
    return (0..<list.numberOfRows).reduce(into: []) { counts, line in
      if list.rowView(atRow: line, makeIfNecessary: true)?.isGroupRowStyle == true {
        counts.append(0)
      } else {
        counts[counts.count - 1] += 1
      }
    }
  }

  /// The checkbox on a line, once the line is in view: SwiftUI fills in no others.
  private func box(_ line: Int) -> NSButton? {
    all(NSButton.self, in: list?.view(atColumn: 0, row: line, makeIfNecessary: false)).first
  }

  func tick(_ line: Int) -> Tick? {
    switch box(line)?.state {
    case .on: .all
    case .mixed: .some
    case .off: Tick.none
    default: nil
    }
  }

  func press(_ line: Int) async throws {
    list?.scrollRowToVisible(line)
    try await until { box(line) != nil }
    let button = try #require(box(line))
    try page.click(button.convert(NSPoint(x: button.bounds.midX, y: button.bounds.midY), to: nil), in: window)
    // As between any two real clicks: SwiftUI loses changes made with no turn of the run loop between them.
    try await Task.sleep(for: .milliseconds(10))
  }

  /// Presses the chevron beside a folder.
  func pressChevron(_ line: Int) throws {
    let row = try #require(list?.rowView(atRow: line, makeIfNecessary: true))
    let chevron = try #require(row.subviews.compactMap { $0 as? NSButton }.first)
    // Not `performClick`: it waits in a loop of its own, and can end the whole test run, which then looks passed.
    chevron.sendAction(chevron.action, to: chevron.target)
  }

  private static let codes: [String: (String, UInt16)] = [
    "Up": ("\u{F700}", 126), "Down": ("\u{F701}", 125), "Left": ("\u{F702}", 123), "Right": ("\u{F703}", 124),
    "Space": (" ", 49), "Escape": ("\u{1B}", 53),
  ]
  func key(_ name: String) throws {
    let (typed, code) = try #require(Self.codes[name])
    try page.press(typed, code: code, in: window)
  }

  private func isFolder(_ line: Int) -> Bool {
    list?.isExpandable(list?.item(atRow: line)) == true
      && list?.rowView(atRow: line, makeIfNecessary: true)?.isGroupRowStyle == false
  }

  /// Opens every folder, from the last up, so the lines above stay where they are.
  func openEveryFolder() async throws {
    let list = try #require(list)
    for line in (0..<list.numberOfRows).reversed() where isFolder(line) {
      let before = list.numberOfRows
      try pressChevron(line)
      try await until { list.numberOfRows > before }
    }
  }
}
