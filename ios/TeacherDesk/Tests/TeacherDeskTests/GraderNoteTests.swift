import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// A note half typed on a student's work is kept however its box goes, but by Cancel.
extension GraderTests {
  enum Leaving: String, CaseIterable {
    case done, next, tool, toolsAway, level, aReturn, anotherPage, quitting
  }

  @Test("H8a: a note half typed is kept, once, whichever way it is left", arguments: Leaving.allCases)
  func keepsANoteHalfTyped(_ way: Leaving) async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let (grader, sheet) = try await page.withNoteTool()
    let had = try await page.notes().kept
    let level = try #require(grader.shown.cards.first)
    if way == .aReturn {
      grader.pick(try #require(level.levels.first).key, on: level.rowId, for: grader.shown.cell)
      await grader.read()
    }
    try await page.write("Label both", on: sheet, x: 0.6)
    #expect(try await page.notes().kept == had)
    switch way {
    case .done: grader.close()
    case .next: grader.step(\.next)
    case .tool: grader.work.look.pick(.tick)
    case .toolsAway: grader.work.look.toggleTools()
    case .level: grader.pick(try #require(level.levels.last).key, on: level.rowId, for: grader.shown.cell)
    case .aReturn: grader.give(.return, on: grader.place)
    case .anotherPage: page.desk.place = .page(.dashboard)
    case .quitting: await page.desk.quit()
    }
    try await until { try await page.notes().kept.count > had.count }
    if way == .aReturn { try await until { try await page.notes().given.contains("Label both") } }
    await grader.finish()
    #expect(try await page.notes().kept == had + ["Label both"])
    #expect(grader.work.look.note == nil)
  }

  @Test("H7 H8 H8a: another note begun, and Escape, keep what is typed. Cancel or no words keep nothing")
  func dropsANoteOnlyWhenAsked() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let (grader, sheet) = try await page.withNoteTool()
    let had = try await page.notes().kept
    try await page.write("First", on: sheet, x: 0.6)
    try await page.write("Second", on: sheet, x: 0.3, y: 0.6)
    try await until { try await page.notes().kept == had + ["First"] }
    try page.press("Escape")
    try await until { grader.work.look.note == nil }
    try await until { try await page.notes().kept == had + ["First", "Second"] }
    try await page.write("Nor this", on: sheet, x: 0.4, y: 0.6)
    try page.click(Labels.cancel)
    try await until { grader.work.look.note == nil }
    try await page.write("  ", on: sheet, x: 0.5, y: 0.6)
    grader.close()
    try await page.isClosed()
    #expect(try await page.notes().kept == had + ["First", "Second"])
  }
}

extension GraderInWindow {
  /// The Grader on a page to mark, with the Note tool in hand.
  fileprivate func withNoteTool() async throws -> (Grader, SheetView) {
    let grader = try await open("sci8a1") { !$0.pages.isEmpty && $0.markUp != nil }
    let sheets: () -> [SheetView] = { self.sheet?.contentView?.all(SheetView.self) ?? [] }
    try await until { sheets().first?.picture != nil && sheets().first?.frame.width ?? 0 > 100 }
    window.gives(try #require(sheet))
    grader.work.look.toggleTools()
    grader.work.look.pick(.note)
    return (grader, try #require(sheets().first))
  }

  /// Clicks the page there with the Note tool, and types in the box that opens.
  fileprivate func write(_ words: String, on page: SheetView, x: Double, y: Double = 0.3) async throws {
    let look = try #require(grader).work.look
    try click(at: page.convert(page.point(of: Door.PagePoint(x: x, y: y)), to: nil), 1, in: try #require(sheet))
    let isThere = { abs((look.note?.at.x ?? 0) - x) < 0.01 && abs((look.note?.at.y ?? 0) - y) < 0.01 }
    try await until { isThere() && look.scroll?.isWriting == true && look.noteText.isEmpty }
    try press(words.map(String.init))
    try await until { look.noteText == words }
  }

  /// The words of the notes kept on every page, and of those the students have been given.
  fileprivate func notes() async throws -> (kept: [String], given: [String]) {
    func words(_ field: String) async throws -> [String] {
      try await desk.door.engine.value(
        [String].self,
        """
        Object.values(JSON.parse(localStorage.getItem('gb-student-feedback-sci8') ?? '{}').markup ?? {})
          .flatMap(page => page.\(field)?.marks ?? []).filter(({ type }) => type === 'note').map(({ text }) => text)
        """) ?? []
    }
    return (try await words("marks"), try await words("given"))
  }
}
