import AppKit
import Foundation
import Testing

@testable import TeacherDesk
@testable import TeacherKit

extension GradebookPictures {
  /// The Grader on each kind of work, by day and by night: one at a time, as the keyboard is in one window only.
  @Test(.enabled(if: folder != nil), .serialized, arguments: [NSAppearance.Name.aqua, .darkAqua])
  func takesTheGrader(_ look: NSAppearance.Name) async throws {
    let page = try await GraderInWindow(try OneMac(), setUp: GraderTests.benchmark)
    defer { page.close() }
    page.window.appearance = NSAppearance(named: look)
    let works = [
      ("standard", "sci8a3"), ("advanced", "sci8a19"), ("single", "sci8a18"), ("competencies", "sci8a2"),
      ("points", "sci8q12"), ("complete", "sci8a13"),
    ]
    let rows = page.grid.shown.sheet.rows
    let pair = try #require(rows.firstIndex { $0.student.id.rawValue == "st17" })
    let missing = try #require(try rows.indices.first { try page.at($0, "sci8a4").cell.studentId.rawValue == "st6" })
    let others = [
      ("missing", "sci8a4", missing), ("nothing", "sci8a21", 0), ("group", "sci8a21", pair),
      ("benchmark", "made-reading", 0),
    ]
    for (name, work, row) in works.map({ ($0, $1, 0) }) + others {
      try await page.open(row, work)
      try #require(page.sheet).beKey()
      try await Task.sleep(for: .milliseconds(500))
      if name == "standard" {
        page.grader?.focus = .box(.comment)
        try await page.settle()
        try page.press("Enter", "a", "Enter", "b", "Enter", "c")
        try await page.settle()
        try take(try #require(page.sheet), over: page.window, "grader-comment-\(look == .aqua ? "light" : "dark")")
        page.grader?.focus = page.grader?.shown.cards.first.map { .card($0.rowId) }
        try await page.settle()
      }
      try take(try #require(page.sheet), over: page.window, "grader-\(name)-\(look == .aqua ? "light" : "dark")")
      if name == "standard" { try await takeTheReturn(page, look == .aqua ? "light" : "dark") }
      page.grader?.close()
      try await until { page.sheet == nil }
    }
  }

  /// A draft with one comment shut and one open, and the same grade returned.
  private func takeTheReturn(_ page: GraderInWindow, _ look: String) async throws {
    let grader = try #require(page.grader)
    let (first, second) = (grader.shown.cards[0], grader.shown.cards[1])
    grader.comment(on: first)
    try await until { grader.focus == .box(.row(first.rowId, .comment)) && grader.editor != nil }
    for letter in "Label each part, so someone else could build it." { try page.press(String(letter)) }
    try await until { grader.text(in: .row(first.rowId, .comment)).hasSuffix("it.") }
    grader.comment(on: first)
    grader.comment(on: second)
    try await page.settle()
    try await until { grader.shown.returning?.mark.isEmpty == false }
    try await page.settle()
    try take(try #require(page.sheet), over: page.window, "grader-draft-\(look)")
    grader.give(.return, on: grader.place)
    try await until { grader.shown.returning?.mark.isEmpty == true }
    try await page.settle()
    try take(try #require(page.sheet), over: page.window, "grader-returned-\(look)")
    grader.give(.takeBack, on: grader.place)
    try await until { grader.told != nil }
    try await page.settle()
    try take(try #require(page.sheet), over: page.window, "grader-taking-back-\(look)")
  }

  /// The app's whole window with the Grader over it, by day or with `FV_WINDOW=dark` by night, as the window server has
  /// it: the student list and the top bar draw themselves nowhere else. It stands behind every other window, and in a
  /// run of its own.
  @Test(.enabled(if: folder != nil && ProcessInfo.processInfo.environment["FV_WINDOW"] != nil))
  func takesTheWindow() async throws {
    let name = ProcessInfo.processInfo.environment["FV_WINDOW"] == "dark" ? "dark" : "light"
    let desk = try OneMac().desk()
    await desk.open()
    await desk.startDemo()
    desk.place = .page(.gradebook)
    let page = SpokenWindow(DeskWindow(desk: desk), look: name == "dark" ? .darkAqua : .aqua)
    defer { page.close() }
    page.window.setFrame(NSRect(x: 0, y: 0, width: 1440, height: 900), display: true)
    var grid: GridScroll? { page.window.contentView?.all(GridScroll.self).first }
    try await until { grid?.shown.sheet.rows.isEmpty == false }
    page.window.beKey()
    try await Task.sleep(for: .seconds(1))
    try #require(grid).model.gradeFromTop(Door.AssessmentId(rawValue: GraderTests.rubric))
    try await until { page.window.grader?.isVisible == true && grid?.model.grading?.focus != nil }
    let sheet = try #require(page.window.grader)
    sheet.beKey()
    try await Task.sleep(for: .seconds(2))
    try write(try onScreen([sheet, page.window]), "window-grader-1440-\(name)")
    try #require(grid?.model.grading).close()
    try await until { page.window.grader == nil && grid?.model.grading == nil }
    try await Task.sleep(for: .seconds(2))
    try write(try onScreen([page.window]), "window-gradebook-1440-\(name)")
  }

  /// The test's own windows, the front one first. What is on the screen besides is not looked at.
  private func onScreen(_ windows: [NSWindow]) throws -> NSBitmapImageRep {
    typealias Take = @convention(c) (CGRect, CFArray, UInt32) -> Unmanaged<CGImage>?
    let found = try #require(dlsym(UnsafeMutableRawPointer(bitPattern: -2), "CGWindowListCreateImageFromArray"))
    var ids = windows.map { UnsafeRawPointer(bitPattern: $0.windowNumber) }
    let list = try #require(CFArrayCreate(nil, &ids, ids.count, nil))
    // Without their shadows, and as sharp as the screen.
    let image = try #require(unsafeBitCast(found, to: Take.self)(.null, list, 1 | 8))
    return NSBitmapImageRep(cgImage: image.takeRetainedValue())
  }

  /// Work that is out for revision, and then what is said when a level is taken off.
  @Test(.enabled(if: folder != nil), .serialized, arguments: [NSAppearance.Name.aqua, .darkAqua])
  func takesTheRevising(_ look: NSAppearance.Name) async throws {
    let page = try await GraderInWindow(try OneMac())
    defer { page.close() }
    page.window.appearance = NSAppearance(named: look)
    let name = look == .aqua ? "light" : "dark"
    let student = try page.at(0, GraderTests.rubric).cell.studentId.rawValue
    try await page.run(
      """
      returnForRevision('sci8', '\(student)', '\(GraderTests.rubric)',
        { what_to_fix: 'Add a date.', revise_by: null, criterion_ids: [], keep_grade: true }, 'key-1')
      """)
    let grader = try await page.open(0, GraderTests.rubric)
    let sheet = try #require(page.sheet)
    sheet.beKey()
    try await until { grader.shown.returning?.mark == Rules.GraderLabels.revising }
    try await Task.sleep(for: .milliseconds(500))
    try take(sheet, "grader-revising-\(name)")
    try page.press("ArrowRight")
    try await until { try grader.shown.cell == page.at(1, GraderTests.rubric).cell }
    let card = try #require(grader.shown.cards.first)
    let chosen = try #require(card.levels.first { $0.isChosen })
    grader.pick(chosen.key, on: card.rowId, for: grader.shown.cell)
    try await until { grader.told?.change != nil }
    try await page.settle()
    try await Task.sleep(for: .milliseconds(400))
    try take(sheet, "grader-undo-\(name)")
  }

  /// Show and the ▾ open, and a question, by day or with `FV_MENUS=dark` by night. In a run of its own: once a menu has
  /// been open, the next event to reach the app ends the run (GradebookMenuKeysTests.swift).
  @Test(.enabled(if: folder != nil && ProcessInfo.processInfo.environment["FV_MENUS"] != nil))
  func takesTheReturnMenus() async throws {
    let name = ProcessInfo.processInfo.environment["FV_MENUS"] == "dark" ? "dark" : "light"
    let page = try await GraderInWindow(try OneMac())
    defer { page.close() }
    page.window.appearance = NSAppearance(named: name == "dark" ? .darkAqua : .aqua)
    let grader = try await page.open(0, GraderTests.rubric)
    let sheet = try #require(page.sheet)
    sheet.beKey()
    for key in ["1", "ArrowRight", "1"] { try page.press(key) }
    try await until { grader.shown.show?.choices.first?.count == 2 && grader.shown.returning?.mark.isEmpty == false }
    try await page.settle()
    grader.give(.returnAll, on: grader.place)
    try await until { sheet.over?.isVisible == true }
    let question = try #require(sheet.over)
    question.beKey()
    try await Task.sleep(for: .milliseconds(600))
    try take(question, over: sheet, "grader-question-\(name)")
    grader.asked = nil
    try await until { sheet.over == nil }
    for (line, file) in [(Rules.GraderLabels.toReturn, "show"), (Rules.GraderLabels.returnOne, "more")] {
      let button = try #require(page.menuButton(with: line))
      nonisolated(unsafe) let menu = try #require(button.menu)
      var failed: (any Error)? = CancellationError()
      let timer = Timer(timeInterval: 0.4, repeats: false) { _ in
        MainActor.assumeIsolated {
          let isMenu = { (window: NSWindow) in window.isVisible && window.className.contains("Menu") }
          do {
            try take(try #require(NSApp.windows.first(where: isMenu)), over: sheet, "grader-\(file)-\(name)")
            failed = nil
          } catch { failed = error }
          menu.cancelTracking()
        }
      }
      RunLoop.main.add(timer, forMode: .common)
      button.performClick(nil)
      if let failed { throw failed }
    }
  }

  /// The bar of levels by itself: three criteria with a different level chosen on each, where only that name is short,
  /// and a rubric's own six at the Grader's narrowest and widest.
  @Test(.enabled(if: folder != nil), .serialized, arguments: [false, true])
  func takesTheLevelBars(isSix: Bool) async throws {
    let page = try await GraderInWindow(try OneMac(), setUp: isSix ? GraderTests.sixLevels : "0")
    defer { page.close() }
    let grader = try await page.open(0, GraderTests.rubric)
    for (at, key) in [(0, 2.0), (1, 3), (2, 4)] where grader.shown.cards.indices.contains(at) {
      let isChosen = { grader.shown.cards[at].levels.contains { $0.key == key && $0.isChosen } }
      if !isChosen() { grader.pick(key, on: grader.shown.cards[at].rowId, for: grader.shown.cell) }
      try await until { isChosen() }
    }
    for width in isSix ? [CGFloat(672), 928] : [440, 928] {
      let bars = try await BarInWindow(Array(grader.shown.cards.prefix(3)), grader, width)
      try take(bars.window, "grader-bars-\(isSix ? "six" : "four")-\(Int(width))")
      bars.window.close()
    }
  }

  /// The message with its Undo, on each kind of work with a box to type in.
  @Test(.enabled(if: folder != nil), .serialized, arguments: GraderTests.messageWorks)
  func takesTheGradersMessage(_ kind: String, _ work: String) async throws {
    let page = try await GraderInWindow(try OneMac(), setUp: GraderTests.benchmark)
    defer { page.close() }
    let grader = try await page.open(0, work)
    try #require(page.sheet).beKey()
    try await page.tell(with: grader)
    try await Task.sleep(for: .milliseconds(400))
    try take(try #require(page.sheet), over: page.window, "grader-message-\(kind)")
  }

  /// The message at the bottom, on a long rubric scrolled down with the levels just cleared at the top.
  @Test(.enabled(if: folder != nil))
  func takesTheLowMessage() async throws {
    let page = try await GraderInWindow(try OneMac(), setUp: GraderTests.longRubric)
    defer { page.close() }
    let grader = try await page.open(0, GraderTests.rubric)
    let card = try await page.chosen(3, with: grader)
    try await page.scrollToTop { page.levels(3) }
    grader.pick(try #require(card.levels.first { $0.isChosen }).key, on: card.rowId, for: grader.shown.cell)
    try await until { page.message != nil }
    try await Task.sleep(for: .milliseconds(400))
    try take(try #require(page.sheet), over: page.window, "grader-message-low")
  }

  /// A rubric's own six levels, in the smallest window.
  @Test(.enabled(if: folder != nil)) func takesSixLevels() async throws {
    let page = try await GraderInWindow(try OneMac(), setUp: GraderTests.sixLevels, width: 800, height: 600)
    defer { page.close() }
    let grader = try await page.open(0, GraderTests.rubric)
    // A draft, whose foot has the most to say.
    try page.press("1")
    try await until { grader.shown.returning?.mark.isEmpty == false }
    try await Task.sleep(for: .milliseconds(500))
    try take(try #require(page.sheet), over: page.window, "grader-six-levels")
  }
}

extension NSWindow {
  /// Draws as it does when the teacher is in it, though no window of a test's ever is: buttons that are on are blue.
  fileprivate func beKey() {
    let yes: @convention(block) (NSWindow) -> Bool = { _ in true }
    for state in [#selector(getter: isKeyWindow), #selector(getter: isMainWindow), Selector(("hasKeyAppearance"))] {
      class_replaceMethod(type(of: self), state, imp_implementationWithBlock(yes), "B@:")
    }
    becomeKey()
  }
}
