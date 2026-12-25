import AppKit
import SwiftUI
import Testing
import WebKit

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.PrintReportsLabels

/// A comment being typed on Print Reports' pages is kept, asked about, and never left out of what prints, whichever of the
/// Mac's own controls is pressed next (docs/plans/reporting-print-parity.md, X).
@MainActor
struct PrintReportsTypingTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  private static let sci8 = Door.ClassId(rawValue: "sci8")
  private static let new = "Kiwi 4417 was here."
  private static let setUp = "saveReportConfig('sci8', { one: { parts: ['header', 'teacher-narrative'] } })"

  /// The pages in the web view, read and typed on as a teacher does.
  private struct Pages {
    let view: WKWebView

    @MainActor func run(_ script: String, _ arguments: [String: Any] = [:]) async throws -> Any? {
      try await view.callAsyncJavaScript(script, arguments: arguments, contentWorld: .page)
    }
    @MainActor func has(_ words: String) async throws -> Bool {
      try await run("return document.querySelector('main')?.innerText.includes(words) === true", ["words": words])
        as? Bool == true
    }
    @MainActor func press(_ button: String) async throws {
      let isPressed = try await run(
        "const at = [...document.querySelectorAll('button')].find(at => at.textContent === words); at?.click(); return !!at",
        ["words": button])
      #expect(isPressed as? Bool == true, "\(button) is not there")
    }
    /// Opens the comment on the page and types over it. The editor stays open.
    @MainActor func type(_ words: String) async throws {
      try await until {
        try await run(
          "document.querySelector('[data-edit-comment]')?.click(); return !!document.querySelector('textarea')")
          as? Bool == true
      }
      _ = try await run(
        """
        const box = document.querySelector('textarea');
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(box, words);
        box.dispatchEvent(new InputEvent('input', { bubbles: true }));
        """, ["words": words])
    }
  }

  private func webView(in view: NSView?) -> WKWebView? {
    guard let view else { return nil }
    return view as? WKWebView ?? view.subviews.lazy.compactMap { webView(in: $0) }.first
  }

  /// The tab, as it is in the app.
  private func tab(_ desk: Desk) async throws -> (PageInWindow, Pages) {
    let reports = try await desk.door.readReports(Self.sci8)
    let report = try await desk.door.readReportShown(Self.sci8)
    let page = PageInWindow(
      desk, showing: PrintTab(desk: desk, classId: Self.sci8, reports: reports, report: report) { _ in })
    try await page.shows("double-sided")
    return (page, Pages(view: try #require(webView(in: page.spoken.window.contentView))))
  }

  private func isSaved(_ desk: Desk) async throws -> Bool {
    let report = try await desk.door.readReportShown(Self.sci8)
    return try await desk.door.readComments(Self.sci8, report: report).contains { $0.text == Self.new }
  }

  // P11 X5 X8 X10 X11 Z12
  @Test func aCommentBeingTypedIsAskedAboutAndNeverLeftOutOfAPrint() async throws {
    let desk = try await PageInWindow.demoDesk(mac, setUp: Self.setUp)
    var (page, pages) = try await tab(desk)
    let question = "Save your changes to"
    try await pages.type(Self.new)
    try page.spoken.press(Labels.nextStudent)
    try await until { try await pages.has(question) }
    #expect(try await !isSaved(desk))

    try await pages.press(Labels.keepEditing)
    try await pages.type(Self.new)
    // Print stops, and nothing opens over the page.
    try page.spoken.key("p", 35, .command)
    try await until { try await pages.has(PrintWords.beforePrinting) }
    try await Task.sleep(for: .milliseconds(300))
    #expect(page.spoken.window.attachedSheet == nil)

    // Another tab, page or class puts these pages away. The words are there on coming back, and quitting asks.
    page.close()
    #expect(desk.asksToQuit)
    (page, pages) = try await tab(desk)
    defer { page.close() }
    try await until { try await pages.has("Unsaved changes") }
    #expect(try await !isSaved(desk))

    try await pages.press(Labels.save)
    try await until { try await isSaved(desk) }
    try await until { !desk.asksToQuit }
    // What prints now is what was written.
    try page.spoken.key("p", 35, .command)
    try await until { page.spoken.window.attachedSheet != nil }
    try await until {
      (try await pages.run("return doReports('pages', [])") as? String)?.contains(Self.new) == true
    }
  }

  // P11 X8 X11: a name in the class list, or Everyone, goes there at once and keeps the words, unsaved.
  @Test(arguments: ["a name", "Everyone"]) func leavingTheStudentKeepsTheirWords(_ way: String) async throws {
    let desk = try await PageInWindow.demoDesk(mac, setUp: Self.setUp)
    let model = PrintReportsModel(desk, Self.sci8, report: try await desk.door.readReportShown(Self.sci8))
    let rows = try await Sidebar.Roster(desk.door, Self.sci8).found("")
    let page = PageInWindow(
      desk,
      showing: HStack {
        PrintList(rows: rows, isSearched: false, model: model).listStyle(.sidebar).frame(width: 240)
        CanvasShown(canvas: model.canvas)
      })
    defer {
      model.close()
      page.close()
    }
    await model.open()
    try await until { model.state?.line.isEmpty == false }
    let pages = Pages(view: model.canvas.view)
    let first = model.state?.shown
    try await pages.type(Self.new)
    if way == "Everyone" {
      model.does("view", "all")
    } else {
      let table = try #require(page.spoken.window.contentView?.all(NSTableView.self).first)
      table.selectRowIndexes([5], byExtendingSelection: false)
    }
    try await until { way == "Everyone" ? model.state?.view == .all : model.state?.shown == rows[5].student.id }
    #expect(model.state?.drafts.map(\.words) == [Self.new] && desk.asksToQuit)
    #expect(try await !isSaved(desk))
    // Print stops, and goes back to them.
    #expect(await model.canvas.does("mayPrint") == "false")
    try await until { try await pages.has("Save your changes to") }
    #expect(model.state?.shown == first && model.state?.view == .one)
    try await pages.press(Labels.discard)
    try await until { model.state?.drafts.isEmpty == true && !desk.asksToQuit }
    #expect(try await !isSaved(desk))
  }

  // W28: a form's words still being typed are saved by a press on the Mac's own bar, before anything prints.
  @Test func wordsHalfTypedInAFormAreSavedByAPress() async throws {
    let desk = try await PageInWindow.demoDesk(
      mac, setUp: "saveReportConfig('sci8', { one: { parts: ['header', 'parent-response'] } })")
    let (page, pages) = try await tab(desk)
    defer { page.close() }
    try await until {
      try await pages.run(
        """
        const at = document.querySelector('[data-part="parent-response"] [contenteditable]');
        if (!at) return false;
        at.focus();
        at.textContent = words;
        at.dispatchEvent(new InputEvent('input', { bubbles: true }));
        return document.activeElement === at;
        """, ["words": Self.new]) as? Bool == true
    }
    func isKept() async throws -> Bool {
      let saved = "JSON.stringify(getReportConfig('sci8').one?.wording ?? null)"
      return try await desk.door.engine.value(String.self, saved)?.contains(Self.new) == true
    }
    #expect(try await !isKept())
    try page.spoken.key("p", 35, .command)
    try await until { try await isKept() }
  }

  // W15 W18: a class with no students has no page to type on, so its words open in a box that can be seen.
  @Test func aClassWithNoStudentsCanChangeItsQuestions() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let made = try await desk.door.engine.value(
      String.self,
      """
      (() => {
        const { id } = createCourse({ name: 'Empty' });
        saveReportConfig(id, { one: { parts: ['header', 'student-reflection-learning'] } });
        return id;
      })()
      """)
    let classId = Door.ClassId(rawValue: try #require(made))
    await desk.openClass(classId)
    let page = PageInWindow(
      desk, showing: PrintTab(desk: desk, classId: classId, reports: [], report: 1) { _ in })
    defer { page.close() }
    let part = "Reflection: My Learning"
    try await page.shows(part)
    let view = try #require(webView(in: page.spoken.window.contentView))
    let pages = Pages(view: view)
    try page.spoken.press(part)
    try await page.shows(Labels.editQuestions)
    try page.spoken.press(Labels.editQuestions)
    try await until {
      try await pages.run("return !!document.querySelector('[role=dialog] textarea')") as? Bool == true
    }
    var shown: NSView? = view
    while let at = shown {
      #expect(at.alphaValue > 0 && !at.isHidden)
      shown = at.superview
    }
  }

  // Z6 Z31: paper that leaves fewer pages shows the last of them.
  @Test func fewerPagesShowTheLastOfThem() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let model = PrintReportsModel(desk, Self.sci8, report: try await desk.door.readReportShown(Self.sci8))
    let under = PageInWindow(desk, showing: CanvasShown(canvas: model.canvas))
    await model.open()
    try await until { model.state?.line.isEmpty == false }
    await model.canvas.does("startFrom", ["report-card"])
    try await until { model.state?.panel.setup == "Report Card" && model.state?.line.isEmpty == false }
    await model.print(in: PrintPanel { _, _ in false })
    try await until { model.state?.box?.isCounting == false && model.state?.box?.pages ?? 0 > 2 }
    let box = PageInWindow(desk, showing: ReportsPrintBox(model: model) { _ in })
    defer {
      box.close()
      model.close()
      under.close()
    }
    let all = Int(try #require(model.state?.box?.pages))
    try await box.shows("Page 1 of \(all)")
    for at in 2...all {
      try box.spoken.press(Labels.nextPage)
      try await box.shows("Page \(at) of \(all)")
    }
    await model.canvas.does("paper", ["legal"])
    try await until { model.state?.paper == .legal && model.state?.box?.isCounting == false }
    let fewer = Int(try #require(model.state?.box?.pages))
    #expect(fewer < all)
    try await box.shows("Page \(fewer) of \(fewer)")
  }
}
