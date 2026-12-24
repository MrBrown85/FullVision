import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The edges that drag, and typing down from a title, in the Mac's Gradebook, line by line
/// (docs/plans/gradebook-parity.md, C7, C9 and E15).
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

  // E15: a double-click on a title types down its column. Return and Tab both save and go down, past the students who
  // take no score, and Escape ends it. One click alone still opens the title's menu.
  @Test func aDoubleClickOnATitleTypesDownTheColumn() async throws {
    let page = try await GridInWindow(mac)
    let column = try page.column("sci8q12")
    var menus = 0
    page.grid.menus.title = { _ in
      menus += 1
      return MenuAsked()
    }
    let (layout, last) = (page.page.shown.layout, page.sheet.rows.count - 1)
    let foot = NSPoint(x: layout.columns[column].left + layout.columns[column].width / 2, y: layout.head - 8)
    func place(_ row: Int) -> Rules.Place { Rules.Place(row: Double(row), column: Double(column)) }
    func doubleClick() async throws {
      try await page.click(at: foot, in: page.grid.heads, count: 2)
      try await until { page.model.boxPlace == place(0) || page.model.saidPlace == place(0) }
      try await page.settle()
    }
    // The second student is Excused, which takes no score.
    page.grid.menus.cellChose(.excused, try page.score(place(1)))
    try await page.settle()
    try #require(try await page.saved(1, column).status == .excused)
    try await doubleClick()
    try #require(page.model.boxPlace == place(0))
    try await page.press("4", "Enter")
    #expect(page.model.box == nil && page.model.place == place(1) && page.model.saidPlace == place(1))
    try await page.press("Enter")
    #expect(page.model.boxPlace == place(2))
    try await page.press("5", "Tab")
    #expect(page.model.boxPlace == place(3))
    #expect(try await page.saved(0, column).points == 4)
    #expect(try await page.saved(2, column).points == 5)
    // Escape ends it: from here Tab goes across again.
    try await page.press("Escape", "Tab")
    #expect(page.model.place?.row == 3 && page.model.place?.column == Double(column + 1))
    #expect(page.model.isTypingDown == false && page.model.grading == nil)
    // The last student's Return ends it too.
    try await doubleClick()
    for _ in 0..<(2 * last + 2) where page.model.place?.row != Double(last) { try await page.press("Enter") }
    try await page.press("Enter")
    #expect(page.model.isTypingDown == false && page.model.box == nil)
    #expect(menus == 0)
    try await page.click(at: foot, in: page.grid.heads)
    try await until { menus == 1 }
  }
}
