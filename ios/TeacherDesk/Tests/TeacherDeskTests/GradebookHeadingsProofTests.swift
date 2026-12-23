import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The headings' keys and tips in the Mac's Gradebook, line by line (docs/plans/gradebook-parity.md, H3, H4, K4 and K7).
/// The menus' own keys are in GradebookMenuKeysTests.swift.
@MainActor
struct GradebookHeadingsProofTests {
  let mac: OneMac
  init() throws { mac = try OneMac() }

  /// Gives one assessment a title too long for any heading.
  private static let long = "Everything We Found Out About How Plants Grow in the Dark, the Shade and the Full Sun"
  private static let lengthened = """
    saveAssessments('sci8', getAssessments('sci8').map(a => a.id === 'sci8q12' ? { ...a, title: '\(long)' } : a))
    """

  private func middle(_ page: GridInWindow, _ heading: Heading) -> NSPoint {
    let box = page.page.shown.box(of: heading)
    return page.grid.heads.convert(NSPoint(x: box.midX, y: box.midY), to: nil)
  }

  // K4: Tab goes from the toolbar to the titles, the codes and the scores, one stop each, and back the same way.
  @Test(arguments: [Rules.View.scores, .competencies])
  func theTitlesAndTheCodesAreEachOneTabStop(_ view: Rules.View) async throws {
    let page = try await GradebookWindow(try await GradebookOpened.open(mac).desk)
    defer { page.close() }
    try await until { page.grid != nil }
    page.show(view)
    try await until { page.grid?.shown.layout.isScores == (view == .scores) }
    let grid = try #require(page.grid)
    let (window, heads, layout) = (try #require(grid.window), grid.heads, grid.shown.layout)
    func tab(back: Bool = false) throws { try page.press(back ? "\u{19}" : "\t", code: 48, shift: back) }
    func key(_ typed: String, _ code: UInt16, to heading: Heading) async throws {
      try page.press(typed, code: code)
      try await until { heads.stop == heading }
    }
    try await page.goToSearch()
    try tab()
    try await until { window.firstResponder === heads && heads.stop == .title(0) }
    let last = grid.shown.sheet.pieces.count - 1
    try await key("\u{F703}", 124, to: .title(1))
    try await key("\u{F72B}", 119, to: .title(last))
    // The grid has scrolled to it.
    #expect(heads.visibleRect.contains(NSPoint(x: grid.shown.box(of: .title(last)).midX, y: 5)))
    try await key("\u{F729}", 115, to: .title(0))
    try await key("\u{F703}", 124, to: .title(1))
    if view == .competencies {
      try tab()
      let first = try #require(layout.columns.firstIndex { $0.piece == 1 })
      #expect(window.firstResponder === heads && heads.stop == .code(first))
      try await key("\u{F702}", 123, to: .code(first - 1))
      try await key("\u{F703}", 124, to: .code(first))
      try await key("\u{F72B}", 119, to: .code(layout.columns.count - 1))
      let spoken = try #require(heads.accessibilityFocusedUIElement as? GridElement)
      #expect(spoken.accessibilityLabel()?.isEmpty == false)
    }
    try tab()
    #expect(window.firstResponder === grid && grid.marks.place == nil)
    // Out past the scores, and back in at them, then the headings again.
    try tab()
    try await until { window.firstResponder !== grid && window.firstResponder !== heads }
    try tab(back: true)
    try await until { window.firstResponder === grid }
    try tab(back: true)
    try await until { window.firstResponder === heads }
    if view == .competencies {
      #expect(heads.stop == .code(layout.columns.count - 1))
      try tab(back: true)
      #expect(window.firstResponder === heads && heads.stop == .title(last))
    }
    try tab(back: true)
    try await until { window.firstResponder !== heads && window.firstResponder !== grid }
  }

  // K4: Return opens a slanted title's menu, and ⌃Return an upright one's. The menu keeps the keyboard on the title.
  @Test func aTitlesMenuOpensByKey() async throws {
    let page = try await GridInWindow(mac)
    var asked: [Rules.Work] = []
    page.grid.menus.title = { work in
      asked.append(work)
      return MenuAsked()
    }
    page.grid.window?.makeFirstResponder(page.grid.heads)
    try await page.press("ArrowRight", "ArrowRight", "Enter")
    try await until { asked == [try page.work(2)] && !page.grid.isMenuOpen }
    #expect(page.grid.window?.firstResponder === page.grid.heads)
    page.grid.heads.showContextMenu(forSelection: nil)
    try await until { asked == [try page.work(2), try page.work(2)] }
  }

  // H3: a long title shows whole under the pointer or the keyboard, in both views, and a short one adds nothing. In
  // Competencies a click or Return opens the assessment.
  @Test(arguments: [Rules.View.scores, .competencies])
  func aLongTitleShowsWhole(_ view: Rules.View) async throws {
    let page = try await GridInWindow(mac, view, setUp: Self.lengthened)
    let (grid, tips) = (page.grid, page.grid.tips)
    tips.pause = .milliseconds(20)
    let at = page.page.shown.layout.columns[try page.column("sci8q12")].piece
    grid.reveal(row: nil, column: page.page.shown.column(of: .title(at)))
    var point = middle(page, .title(at))
    // A slanted title is over its column only at its foot.
    if view == .scores { point.y -= page.page.shown.layout.titles / 2 - 6 }
    grid.hover(point)
    #expect(tips.shown == nil)
    try await until { tips.shown == HeadingAbout(words: Self.long) }
    grid.hover(nil)
    #expect(tips.shown == nil)
    grid.window?.makeFirstResponder(grid.heads)
    #expect(tips.shown == nil)
    grid.heads.go(to: .title(at))
    #expect(tips.shown?.words == Self.long)
    // K7: Escape closes it, and so does leaving.
    try await page.press("Escape")
    #expect(tips.shown == nil && grid.window?.firstResponder === grid.heads)
    grid.heads.go(to: .title(at))
    grid.window?.makeFirstResponder(grid)
    #expect(tips.shown == nil)
    guard view == .competencies else { return }
    var opened: [Int] = []
    grid.menus.page = { opened.append($0) }
    let box = page.page.shown.box(of: .title(at))
    try await page.click(at: NSPoint(x: box.midX, y: 14), in: grid.heads)
    grid.window?.makeFirstResponder(grid.heads)
    grid.heads.go(to: .title(at))
    try await page.press("Enter")
    #expect(opened == Array(repeating: page.page.shown.column(of: .title(at)), count: 2))
    let work = try #require(page.model.shown?.work(under: opened[0]))
    #expect(work.page.absoluteString == "https://fullvision.ca/assignments?course=sci8&open=sci8q12")
  }

  // H4: a code's tip has its wording, its group and its I Can statements, on hover, by key and on a click.
  @Test func aCodeSaysWhatItStandsFor() async throws {
    let page = try await GridInWindow(mac, .competencies)
    let (grid, tips) = (page.grid, page.grid.tips)
    tips.pause = .milliseconds(20)
    let columns = page.sheet.pieces.flatMap(\.columns)
    let at = try #require(columns.firstIndex { $0.row?.isCode == true && $0.row?.iCan.isEmpty == false })
    let row = try #require(columns[at].row)
    let about = HeadingAbout(code: row.name, words: row.about, folder: row.folder, iCan: row.iCan)
    #expect(!about.words.isEmpty && !about.folder.isEmpty && about.words != about.code)
    grid.reveal(row: nil, column: at)
    grid.hover(middle(page, .code(at)))
    try await until { tips.shown == about }
    grid.hover(nil)
    grid.window?.makeFirstResponder(grid.heads)
    grid.heads.go(to: .code(at))
    #expect(tips.shown == about)
    grid.window?.makeFirstResponder(grid)
    #expect(tips.shown == nil)
    let box = page.page.shown.box(of: .code(at))
    try await page.click(at: NSPoint(x: box.midX, y: box.midY), in: grid.heads)
    #expect(tips.shown == about)
    // A criterion's name is not a code, so only its words are said.
    let criterion = try #require(columns.firstIndex { $0.row?.isCode == false })
    #expect(page.page.shown.about(.code(criterion))?.code.isEmpty == true)
  }

  // K7: a tip is centred under its heading, and stays inside the window.
  @Test func aTipStaysInsideTheWindow() {
    let (size, window) = (NSSize(width: 200, height: 80), NSRect(x: 100, y: 100, width: 1000, height: 600))
    func origin(_ x: CGFloat, _ y: CGFloat = 500) -> NSPoint {
      CardPanel.centred(size, under: NSRect(x: x, y: y, width: 60, height: 26), in: window)
    }
    #expect(origin(500) == NSPoint(x: 430, y: 414))
    #expect(origin(110) == NSPoint(x: 108, y: 414))
    #expect(origin(1040, 120) == NSPoint(x: 892, y: 108))
  }
}
