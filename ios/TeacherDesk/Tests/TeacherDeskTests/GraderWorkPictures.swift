import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

extension GradebookPictures {
  /// The work beside the grading: pages, marks and a note, a rubric over the work, writing, a recording, nothing in, and a
  /// group graded row by row.
  @Test(.enabled(if: folder != nil), .serialized, arguments: [NSAppearance.Name.aqua, .darkAqua])
  func takesTheWork(_ look: NSAppearance.Name) async throws {
    let name = look == .aqua ? "light" : "dark"
    let page = try await GraderInWindow(try OneMac(), setUp: GraderTests.eachStudent, height: 900)
    defer { page.close() }
    page.window.appearance = NSAppearance(named: look)
    struct Shot {
      let (name, work): (String, String)
      let fits: (Rules.GraderWorkSide) -> Bool
      init(_ name: String, _ work: String, _ fits: @escaping (Rules.GraderWorkSide) -> Bool) {
        (self.name, self.work, self.fits) = (name, work, fits)
      }
    }
    let shots = [
      Shot("pages", "sci8a1", { !$0.pages.isEmpty }), Shot("add", "sci8a1", { $0.add != nil }),
      Shot("writing", "sci8a4", { !$0.writings.isEmpty }),
      Shot("recording", "sci8a5", { $0.recording?.parts.isEmpty == false }),
      Shot("link", "sci8a5", { $0.recording?.link != nil }),
    ]
    for shot in shots {
      let grader = try await page.open(shot.work, where: shot.fits)
      try await Task.sleep(for: .seconds(2))
      try take(try #require(page.sheet), over: page.window, "grader-work-\(shot.name)-\(name)")
      if shot.name == "pages" { try await takeTheMarks(page, grader, name) }
      grader.close()
      try await until { page.sheet == nil }
    }
    let pair = try #require(page.grid.shown.sheet.rows.firstIndex { $0.student.id.rawValue == "st17" })
    let grader = try await page.open(pair, "sci8a21")
    try await Task.sleep(for: .seconds(1))
    try take(try #require(page.sheet), over: page.window, "grader-work-rows-\(name)")
    grader.close()
    try await until { page.sheet == nil }
  }

  private func takeTheMarks(_ page: GraderInWindow, _ grader: Grader, _ name: String) async throws {
    let (look, sheet) = (grader.work.look, try #require(page.sheet))
    let first = try #require(sheet.contentView?.all(SheetView.self).first)
    look.toggleTools()
    for (tool, places) in [
      (Rules.MarkTool.pen, [(0.1, 0.1), (0.3, 0.12), (0.5, 0.1)]), (.highlight, [(0.1, 0.2), (0.6, 0.2)]),
      (.tick, [(0.8, 0.1)]), (.cross, [(0.8, 0.2)]),
    ] {
      look.pick(tool)
      for (at, (x, y)) in places.enumerated() {
        let place = Door.PagePoint(x: x, y: y)
        if at == 0 { look.press(on: first, at: place) } else { look.draw(to: place) }
      }
      look.lift()
      try await Task.sleep(for: .milliseconds(300))
    }
    look.pick(.note)
    look.press(on: first, at: Door.PagePoint(x: 0.3, y: 0.35))
    try await until { look.note != nil }
    look.noteText = "Say why the cell wall matters here."
    #expect(look.saveNote())
    look.press(on: first, at: Door.PagePoint(x: 0.7, y: 0.45))
    try await Task.sleep(for: .seconds(1))
    try take(sheet, "grader-work-marks-\(name)")
    look.toggleTools()
    look.rotate()
    try await Task.sleep(for: .milliseconds(400))
    look.zoom(isIn: true)
    grader.work.edge.swapPlace()
    try await Task.sleep(for: .seconds(1))
    try take(sheet, "grader-work-over-\(name)")
    grader.work.edge.swapPlace()
    look.choose("width")
    look.rotate()
  }
}
