import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The rubric's edge beside a student's work, and the rubric over it, by the mouse.
extension GraderTests {
  @Test("E3a: Escape during a drag puts the width back, and moving the mouse on, still held, changes nothing")
  func escapeEndsADrag() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open("sci8a1") { !$0.pages.isEmpty }
    let edge = grader.work.edge
    if edge.isOver { edge.swapPlace() }
    try await until { edge.laid?.isOver == false && edge.dragged == nil }
    page.window.gives(try #require(page.sheet))
    try await page.settle()
    let was = edge.width
    let handle = try page.place(of: Labels.rubricWidth)
    try page.drag(from: handle, by: [NSSize(width: 10, height: 0), NSSize(width: 30, height: 0)], lets: false)
    try await until { edge.dragged != nil && edge.width != was }
    try page.press("Escape")
    try await until { edge.dragged == nil }
    let on = NSPoint(x: handle.x + 40, y: handle.y)
    try page.drag(from: on, by: [NSSize(width: 20, height: 0), NSSize(width: 20, height: 0)], isDown: true)
    try await page.settle()
    #expect(edge.dragged == nil && edge.width == was && page.sheet != nil)
    // The next drag is its own.
    try page.drag(from: handle, by: [NSSize(width: 10, height: 0), NSSize(width: 30, height: 0)])
    try await until { edge.dragged == nil && edge.width == was - 40 }
  }

  @Test("E10: with the rubric over the work, a page at Fit Width is pulled out from under it")
  func pullsAPageOut() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open("sci8a1") { !$0.pages.isEmpty }
    page.window.gives(try #require(page.sheet))
    let (edge, look) = (grader.work.edge, grader.work.look)
    if !edge.isOver { edge.swapPlace() }
    look.choose("width")
    look.choose("100")
    try await until { edge.isOver && look.laid?.fit == .width && look.laid?.zoom == 100 && look.covered > 100 }
    try await page.settle()
    let pane = try #require(look.scroll)
    try await until { pane.documentView?.frame.width ?? 0 >= pane.bounds.width + look.covered - 1 }
    let sheet = try #require(page.sheet?.contentView?.all(SheetView.self).first)
    let clear = pane.bounds.width - look.covered
    // It is in the middle until it is moved.
    #expect(pane.contentView.bounds.minX < 1, "\(pane.contentView.bounds)")
    let right = { sheet.convert(sheet.bounds, to: pane).maxX }
    #expect(right() > clear)
    let start = sheet.convert(sheet.point(of: Door.PagePoint(x: 0.3, y: 0.3)), to: nil)
    try page.drag(from: start, by: Array(repeating: NSSize(width: -100, height: 0), count: 9))
    try await page.settle()
    #expect(right() <= clear, "\(pane.contentView.bounds) \(pane.documentView?.frame.width ?? 0)")
  }

  @Test("E16: with the work above the rubric, ⋯ has no Rubric Over the Work", arguments: [true, false])
  func floatsOnlyBesideTheWork(_ isWide: Bool) async throws {
    let page = try await GraderInWindow(mac, width: isWide ? 1440 : 860)
    defer { page.close() }
    let grader = try await page.open("sci8a1") { !$0.pages.isEmpty }
    try await until { grader.work.edge.total > 0 }
    try await page.settle()
    #expect(grader.work.edge.isStacked == !isWide)
    #expect((page.menu(with: Labels.rubricOver) != nil) == isWide)
    #expect(page.menu(with: Labels.unsubmit) != nil)
  }
}
