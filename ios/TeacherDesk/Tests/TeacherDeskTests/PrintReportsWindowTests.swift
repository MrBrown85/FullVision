import AppKit
import SwiftUI
import TeacherKitTesting
import Testing
import WebKit

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.PrintReportsLabels

/// Print Reports in its window: whose pages a kept copy shows, a form's words in other classes, and a part moved
/// (docs/plans/reporting-print-parity.md). With FV_PICTURES it takes a picture of each.
@MainActor @Suite(.inTime)
struct PrintReportsWindowTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  private static let sci8 = Door.ClassId(rawValue: "sci8")

  /// The tab with the class list beside it.
  private struct Both: View {
    let desk: Desk
    let rows: [Door.RosterRow]
    let model: PrintReportsModel

    var body: some View {
      HStack(spacing: 0) {
        PrintList(rows: rows, isSearched: false, model: model).listStyle(.sidebar).frame(width: 240)
        if let state = model.state { PartsPanel(panel: state.panel, model: model).frame(width: 300) }
        CanvasShown(canvas: model.canvas)
      }
    }
  }

  private struct Opened {
    let desk: Desk
    let model: PrintReportsModel
    let rows: [Door.RosterRow]
    let page: PageInWindow

    /// Every word on the pages, a copy's own included.
    @MainActor func words() async throws -> String {
      let script = """
        const all = at => at.shadowRoot ? at.shadowRoot.textContent : '';
        return [...document.querySelectorAll('main *')].map(all).join(' ') + document.querySelector('main').innerText;
        """
      let words = try await model.canvas.view.callAsyncJavaScript(script, contentWorld: .page)
      return words as? String ?? ""
    }

    /// Presses a name in the class list, as a click does.
    @MainActor func press(_ id: Door.StudentId) throws {
      let table = try #require(page.spoken.window.contentView?.all(NSTableView.self).first)
      let row = try #require(rows.firstIndex { $0.student.id == id })
      table.selectRowIndexes([row], byExtendingSelection: false)
    }
  }

  private func open(setUp: String? = nil) async throws -> Opened {
    let desk = try await PageInWindow.demoDesk(mac, setUp: setUp)
    let model = PrintReportsModel(desk, Self.sci8, report: try await desk.door.readReportShown(Self.sci8))
    let rows = try await Sidebar.Roster(desk.door, Self.sci8).found("")
    let page = PageInWindow(desk, showing: Both(desk: desk, rows: rows, model: model))
    await model.open()
    try await until { model.state?.line.isEmpty == false }
    await model.refresh()
    return Opened(desk: desk, model: model, rows: rows, page: page)
  }

  private func picture(_ opened: Opened, _ name: String) async throws {
    guard GradebookPictures.folder != nil else { return }
    try await Task.sleep(for: .seconds(1))
    try GradebookPictures().take(opened.page.spoken.window, name)
  }

  // AA3 (review): a copy shows the pages of the student whose row is pressed, and one it doesn't hold is back on their own report as it is now.
  @Test func aCopyShowsTheStudentWhoseRowIsPressed() async throws {
    let opened = try await open()
    let (model, rows) = (opened.model, opened.rows)
    defer {
      model.close()
      opened.page.close()
    }
    let (first, second, third) = (rows[1].student, rows[4].student, rows[7].student)
    await model.canvas.does("pickNobody")
    for (at, student) in [first, second].enumerated() {
      try await until { model.state?.students.count(where: \.isPicked) == at }
      await model.canvas.does("tick", [student.id.rawValue])
    }
    try await until { model.state?.students.count(where: \.isPicked) == 2 }
    let file = PrintedFile()
    await model.print(in: file.panel)
    await model.canvas.does("setWho", ["all"])
    try await until { model.state?.box?.students.count == 2 && model.state?.box?.isCounting == false }
    await model.printNow(in: file.panel)
    await model.refresh()
    let copy = try #require(model.copies.first?.id)
    await model.open(copy: copy)
    try await until { model.copyId == copy }
    let names = [first, second, third].map(\.name)
    for (pressed, isInCopy) in [(second, true), (first, true), (third, false)] {
      try opened.press(pressed.id)
      try await until { model.state?.shown == pressed.id }
      try await until {
        let words = try await opened.words()
        return names.filter(words.contains) == [pressed.name] && model.copyId == (isInCopy ? copy : "")
      }
      if pressed.id != second.id { try await picture(opened, isInCopy ? "copy-pressed" : "copy-not-in-it") }
    }
  }

  // W3 W13: a form's words go to the classes ticked, and Undo takes them out.
  @Test func aFormsWordsGoToAnotherClassAndBack() async throws {
    let opened = try await open(
      setUp: """
        [createCourse({ name: 'Other' }), saveReportConfig('sci8', {
          one: {
            parts: ['header', 'parent-response'],
            wording: { 'parent-response': { intro: 'Please sign kiwi 4417' } },
          },
        })].length
        """)
    let model = opened.model
    defer {
      model.close()
      opened.page.close()
    }
    let press = """
      const row = document.querySelector('[data-part="parent-response"] [aria-haspopup]');
      row.click();
      await new Promise(done => setTimeout(done, 600));
      const line = [...document.querySelectorAll('[role=menuitem]')].find(at => at.textContent === words);
      line?.click();
      return line?.textContent;
      """
    let pressed =
      try await model.canvas.view.callAsyncJavaScript(
        press, arguments: ["words": PrintWords.useElsewhere], contentWorld: .page) as? String
    #expect(pressed == PrintWords.useElsewhere)
    try await until { model.elsewhere != nil }
    let elsewhere = try #require(model.elsewhere)
    #expect(elsewhere.classes.map(\.name) == ["Other"])
    let other = try #require(elsewhere.classes.first).id
    func has() async throws -> Bool {
      let made = "JSON.stringify(getReportConfig('\(other.rawValue)'))"
      return try await opened.desk.door.engine.value(String.self, made)?.contains("kiwi 4417") == true
    }
    #expect(try await !has())
    model.use(in: [other])
    try await until { model.told != nil }
    #expect(try await has())
    model.takeBack()
    try await until { try await !has() }
  }

  // R16 R23: a part let go on another goes above it, and stays there.
  @Test func aPartLetGoOnAnotherGoesAboveIt() async throws {
    let opened = try await open()
    let model = opened.model
    defer {
      model.close()
      opened.page.close()
    }
    func order() -> [String] { model.state?.panel.on.map(\.key.rawValue) ?? [] }
    #expect(order() == ["header", "assessments", "category-summary", "course-grade"])
    let window = opened.page.spoken.window
    let name = try #require(model.state?.panel.on.first { $0.key.rawValue == "assessments" }?.name)
    let row = try #require(opened.page.spoken.places(of: name).first)
    let at = window.convertPoint(fromScreen: NSPoint(x: row.midX, y: row.midY))
    let drop = Dropped("course-grade", at: at, in: window)
    // SwiftUI puts a view of its own behind each part that takes one.
    func views(_ view: NSView) -> [NSView] { [view] + view.subviews.flatMap(views) }
    let all = views(try #require(window.contentView))
    let view = try #require(
      all.last {
        !$0.registeredDraggedTypes.isEmpty && $0.bounds.contains($0.convert(at, from: nil))
      })
    _ = view.draggingEntered(drop)
    _ = view.draggingUpdated(drop)
    try await picture(opened, "part-over")
    #expect(view.prepareForDragOperation(drop) && view.performDragOperation(drop))
    view.concludeDragOperation(drop)
    try await until { order() == ["header", "course-grade", "assessments", "category-summary"] }
    try await until {
      try await opened.desk.door.engine.value(String.self, "getReportConfig('sci8').one.parts.join()")
        == "header,course-grade,assessments,category-summary"
    }
    try await picture(opened, "part-moved")
    #expect(!model.move("header", onto: .assessments))
    #expect(model.move("course-grade", onto: .categorySummary))
    try await until { order() == ["header", "assessments", "category-summary", "course-grade"] }
  }

  // O6: whose report is on screen, and so prints. The names are pressed in the app's own window.
  @Test func aNamePressedInTheListPicksThatStudentsReportAndStaysHere() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let rows = try await Sidebar.Roster(desk.door, Self.sci8).found("").map(\.student.id)
    desk.isPrintingReports = true
    let page = PageInWindow(desk, at: .page(.reporting))
    defer { page.close() }
    let window = page.spoken.window
    window.beKey()
    try await until { window.contentView?.all(NSTableView.self).first?.numberOfRows == rows.count }
    func isAlone(_ at: Int) -> Bool {
      let state = desk.reportsKept.printing?.state
      return state?.shown == rows[at] && state?.students.filter(\.isPicked).map(\.id) == [rows[at]]
    }
    // Before the pages have opened, and then with them open.
    for at in [4, 7] {
      try window.pressRow(at)
      try await until { isAlone(at) || desk.place != .page(.reporting) }
      #expect(isAlone(at) && desk.place == .page(.reporting) && desk.isPrintingReports)
    }
    // With everyone picked, the one whose report shows can be picked alone too.
    let model = try #require(desk.reportsKept.printing)
    model.does("pickAll")
    try await until { model.state?.students.allSatisfy(\.isPicked) == true }
    let shown = try #require(rows.firstIndex { $0 == model.state?.shown })
    try window.pressRow(shown)
    try await until { isAlone(shown) }
    #expect(desk.place == .page(.reporting))
  }

  /// The class list's grades, and its sheets when a report runs long, to look at.
  @Test(.enabled(if: GradebookPictures.folder != nil)) func takesTheClassListsBadges() async throws {
    let opened = try await open()
    defer {
      opened.model.close()
      opened.page.close()
    }
    try await picture(opened, "badges-grades")
    await opened.model.canvas.does("startFrom", ["report-card"])
    try await until { opened.model.state?.students.first?.badge.isEmpty == false }
    try await picture(opened, "badges-sheets")
  }
}

extension NSWindow {
  /// Presses a row of the student list, as a mouse does.
  func pressRow(_ at: Int, held: NSEvent.ModifierFlags = []) throws {
    let table = try #require(contentView?.all(NSTableView.self).first)
    let box = table.convert(table.rect(ofRow: at), to: nil)
    func event(_ type: NSEvent.EventType) throws -> NSEvent {
      try #require(
        NSEvent.mouseEvent(
          with: type, location: NSPoint(x: box.midX, y: box.midY), modifierFlags: held,
          timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: windowNumber, context: nil, eventNumber: 0,
          clickCount: 1, pressure: 1))
    }
    let (down, lift) = (try event(.leftMouseDown), try event(.leftMouseUp))
    // The list waits for the mouse to come up before it goes on, so that is on its way.
    NSApplication.shared.postEvent(lift, atStart: false)
    NSApplication.shared.sendEvent(down)
    // Nobody waited for it: it is given as the app gives it.
    while let next = NSApplication.shared.nextEvent(
      matching: .leftMouseUp, until: .now, inMode: .default, dequeue: true)
    {
      NSApplication.shared.sendEvent(next)
    }
  }
}

/// Text let go over a window, as AppKit tells a view of it.
@MainActor
private final class Dropped: NSObject, @MainActor NSDraggingInfo {
  let draggingDestinationWindow: NSWindow?
  let draggingLocation: NSPoint
  let draggingPasteboard = NSPasteboard.withUniqueName()
  let draggingSourceOperationMask: NSDragOperation = [.copy, .move, .generic]
  var draggedImageLocation: NSPoint { draggingLocation }
  let draggedImage: NSImage? = nil
  let draggingSource: Any? = nil
  let draggingSequenceNumber = 1
  var draggingFormation = NSDraggingFormation.default
  var animatesToDestination = false
  var numberOfValidItemsForDrop = 1
  let springLoadingHighlight = NSSpringLoadingHighlight.none

  init(_ text: String, at point: NSPoint, in window: NSWindow) {
    (draggingDestinationWindow, draggingLocation) = (window, point)
    super.init()
    draggingPasteboard.setString(text, forType: .string)
  }

  func slideDraggedImage(to screenPoint: NSPoint) {}
  func enumerateDraggingItems(
    options: NSDraggingItemEnumerationOptions, for view: NSView?, classes: [AnyClass],
    searchOptions: [NSPasteboard.ReadingOptionKey: Any],
    using block: (NSDraggingItem, Int, UnsafeMutablePointer<ObjCBool>) -> Void
  ) {}
  func resetSpringLoading() {}
}
