import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The edges that drag in the Mac's Gradebook, line by line (docs/plans/gradebook-parity.md, C7 and C9).
@MainActor
struct GradebookEdgesProofTests {
  let mac: OneMac
  init() throws { mac = try OneMac() }

  private func kept(_ page: GridInWindow) async throws -> [Double?] {
    [try await page.desk.door.readNamesWidth(), try await page.desk.door.readTitlesHeight()]
  }

  /// Presses an edge where it is on screen, drags it `by` so many points each time, and lets go. The grid follows it, and
  /// nothing is kept until it is let go.
  private func drag(_ page: GridInWindow, _ at: Int, by moves: [CGFloat]) async throws {
    page.grid.layoutSubtreeIfNeeded()
    let (edge, before) = (page.grid.edges[at], try await kept(page))
    let from = edge.convert(NSPoint(x: edge.bounds.midX, y: edge.bounds.midY), to: nil)
    #expect(page.grid.superview?.hitTest(from) === edge)
    func send(_ kind: NSEvent.EventType, _ by: CGFloat) throws -> NSEvent {
      try #require(
        NSEvent.mouseEvent(
          with: kind, location: NSPoint(x: from.x + (at == 0 ? by : 0), y: from.y - (at == 1 ? by : 0)),
          modifierFlags: [], timestamp: 0, windowNumber: 0, context: nil, eventNumber: 0, clickCount: 1, pressure: 1))
    }
    edge.mouseDown(with: try send(.leftMouseDown, 0))
    for by in moves { edge.mouseDragged(with: try send(.leftMouseDragged, by)) }
    try await page.settle()
    let shown = page.page.shown.layout
    #expect(try await kept(page) == before)
    edge.mouseUp(with: try send(.leftMouseUp, moves.last ?? 0))
    try await page.settle()
    #expect(page.page.shown.layout == shown)
  }

  private func doubleClick(_ edge: GridEdge) throws {
    edge.mouseDown(
      with: try #require(
        NSEvent.mouseEvent(
          with: .leftMouseDown, location: .zero, modifierFlags: [], timestamp: 0, windowNumber: 0, context: nil,
          eventNumber: 0, clickCount: 2, pressure: 1)))
  }

  // C7: the names' edge drags, moves by arrow key, stops at 140 and 480, is remembered, and fits again.
  @Test func theNamesEdgeDrags() async throws {
    let page = try await GridInWindow(mac)
    let door = page.desk.door
    func names() -> CGFloat { page.page.shown.layout.names }
    let fitted = names()
    // A press that goes nowhere keeps nothing.
    try await drag(page, 0, by: [])
    #expect(try await door.readNamesWidth() == nil)
    try await drag(page, 0, by: [20, 60])
    #expect(names() == fitted + 60 && page.grid.people.frame.width == fitted + 60)
    #expect(try await door.readNamesWidth() == Double(fitted + 60))
    try await drag(page, 0, by: [900])
    #expect(names() == 480)
    try await drag(page, 0, by: [-900])
    #expect(names() == 140)
    // The keyboard: 8 points each way, one press after another.
    page.grid.window?.makeFirstResponder(page.grid.edges[0])
    try await page.press("ArrowRight", "ArrowRight", "ArrowRight", "ArrowLeft", "ArrowUp")
    #expect(names() == 156)
    #expect(page.grid.edges[0].accessibilityValue() as? CGFloat == 156)
    #expect(page.grid.edges[0].accessibilityPerformDecrement())
    try await page.settle()
    let again = try await GridInWindow(mac, .competencies)
    #expect(again.page.shown.layout.names == 148)
    try doubleClick(page.grid.edges[0])
    try await page.settle()
    #expect(try await door.readNamesWidth() == nil)
    #expect(names() == fitted)
  }

  // C9: the titles' edge drags from 80 to 400, and is remembered. Upright headings have none.
  @Test func theTitlesEdgeDrags() async throws {
    let page = try await GridInWindow(mac)
    func titles() -> CGFloat { page.page.shown.layout.titles }
    let fitted = titles()
    try await drag(page, 1, by: [40])
    #expect(titles() == fitted + 40)
    #expect(page.grid.heads.frame.height == fitted + 42)
    #expect(try await page.desk.door.readTitlesHeight() == Double(fitted + 40))
    let again = try await GridInWindow(mac)
    #expect(again.page.shown.layout.titles == fitted + 40)
    try await drag(page, 1, by: [900])
    #expect(titles() == 400)
    try await drag(page, 1, by: [-900])
    #expect(titles() == 80)
    page.grid.window?.makeFirstResponder(page.grid.edges[1])
    try await page.press("ArrowDown", "ArrowLeft")
    #expect(titles() == 88)
    page.model.view = .competencies
    try await page.settle()
    page.grid.layoutSubtreeIfNeeded()
    #expect(page.grid.edges[1].isHidden && !page.grid.edges[0].isHidden)
  }
}
