import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The Filter panel on screen, worked as a teacher works it: its boxes and chevrons are pressed.
@MainActor
struct FilterPanelOpen {
  let page: GradebookWindow
  let window: NSWindow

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

  /// The checkbox on a line, once the line is in view: SwiftUI fills in no others.
  private func box(_ line: Int) -> NSButton? {
    all(NSButton.self, in: list?.view(atColumn: 0, row: line, makeIfNecessary: false)).first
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
}
