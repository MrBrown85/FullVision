import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.ObservationsLabels

/// The keys of the Filter panel over Observations. Space ticks, as in the Gradebook's.
@MainActor
struct ObservationsPanelTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  /// The Filter panel, open, with its list's own keys.
  @MainActor
  private struct Panel {
    let page: PageInWindow
    func all<Part: NSView>(_ part: Part.Type) -> [Part] {
      page.spoken.window.childWindows?.flatMap { $0.contentView?.all(part) ?? [] } ?? []
    }
    var list: NSOutlineView? { all(NSOutlineView.self).first }
    /// The boxes under the list: From, then To.
    var days: [NSButton] {
      guard let list else { return [] }
      return all(NSButton.self).filter { !$0.isDescendant(of: list) && $0.title != Labels.clearFilters }
    }

    func choose(_ line: Int) throws {
      let list = try #require(list)
      list.window?.makeFirstResponder(list)
      list.selectRowIndexes([line], byExtendingSelection: false)
    }

    func space() throws {
      let window = try #require(list?.window)
      let event = NSEvent.keyEvent(
        with: .keyDown, location: .zero, modifierFlags: [], timestamp: 0, windowNumber: window.windowNumber,
        context: nil, characters: " ", charactersIgnoringModifiers: " ", isARepeat: false, keyCode: 49)
      window.sendEvent(try #require(event))
    }
  }

  private func openPanel(_ page: PageInWindow) async throws -> Panel {
    let shows = NotificationCenter.default.addObserver(forName: NSPopover.willShowNotification, object: nil, queue: nil)
    {
      nonisolated(unsafe) let popover = $0.object as? NSPopover
      // Whoever is using this Mac would shut it with a click anywhere.
      MainActor.assumeIsolated { popover?.behavior = .applicationDefined }
    }
    defer { NotificationCenter.default.removeObserver(shows) }
    try page.spoken.press(Labels.filter)
    let panel = Panel(page: page)
    try await until { (panel.list?.numberOfRows ?? 0) > 1 }
    return panel
  }

  @Test func spaceTicksABoxOnce() async throws {
    let (page, model) = try await PageInWindow.filtering(mac)
    defer { page.close() }
    let panel = try await openPanel(page)
    try panel.choose(1)
    try panel.space()
    try await until { model.filters.tags.count == 1 }
    // A second answer to the same key would be waiting behind this, and would have taken it off.
    model.filter { try await $0.withDate($1, choice: .week) }
    try await until { model.filters.date == .week }
    #expect(model.filters.tags.count == 1)
  }

  @Test("D27: from Search Tags ↑ goes to the last row and ↓ to the first, and the ends join")
  func arrowsGoRound() async throws {
    let (page, _) = try await PageInWindow.filtering(mac)
    defer { page.close() }
    let panel = try await openPanel(page)
    let list = try #require(panel.list)
    let window = try #require(list.window)
    let search = try #require(panel.all(NSTextField.self).first { $0.isEditable })
    try await TypingTurn.take(page.spoken.window)
    window.makeFirstResponder(search)
    func arrow(_ isUp: Bool) throws {
      let key = String(UnicodeScalar(isUp ? NSUpArrowFunctionKey : NSDownArrowFunctionKey)!)
      let event = NSEvent.keyEvent(
        with: .keyDown, location: .zero, modifierFlags: [.numericPad, .function], timestamp: 0,
        windowNumber: window.windowNumber, context: nil, characters: key, charactersIgnoringModifiers: key,
        isARepeat: false, keyCode: isUp ? 126 : 125)
      window.sendEvent(try #require(event))
    }
    try arrow(true)
    try await until { list.selectedRow == list.numberOfRows - 1 && window.firstResponder === list }
    try arrow(false)
    // The first row is under its heading.
    try await until { list.selectedRow == 1 }
  }

  // A tag that the search has taken from the list is no longer what Space ticks.
  @Test func spaceTicksNothingUnseen() async throws {
    let (page, model) = try await PageInWindow.filtering(mac)
    defer { page.close() }
    let panel = try await openPanel(page)
    let before = try #require(panel.list?.numberOfRows)
    try panel.choose(1)
    let search = try #require(panel.all(NSTextField.self).first { $0.isEditable })
    search.window?.makeFirstResponder(search)
    search.currentEditor()?.insertText("zqx")
    try await until { (panel.list?.numberOfRows ?? before) < before }
    panel.list?.window?.makeFirstResponder(panel.list)
    try panel.space()
    model.filter { try await $0.withDate($1, choice: .week) }
    try await until { model.filters.date == .week }
    #expect(model.filters.tags.isEmpty)
  }

  // Space on From or on its date is theirs, and Custom Dates stays on, though it is the line chosen in the list.
  @Test func spaceOnFromAndItsDateLeavesCustomDatesOn() async throws {
    let (page, model) = try await PageInWindow.filtering(mac)
    defer { page.close() }
    let panel = try await openPanel(page)
    model.filter { try await $0.withDate($1, choice: .custom) }
    try await until { model.filters.date == .custom }
    let lists = try await page.desk.door.rules.noteLists(model.classId, typed: "")
    try await until { panel.days.count == 2 }
    #expect(panel.all(NSDatePicker.self).isEmpty)
    // Up from the foot: the contexts and their heading, then Custom Dates.
    try panel.choose(try #require(panel.list).numberOfRows - lists.contexts.count - 2)
    let from = try #require(panel.days.first)
    func spaceLeavesItOn(_ part: NSView) async throws {
      try #require(part.window?.makeFirstResponder(part) == true)
      try panel.space()
      let had = model.filters.contexts.count
      // Anything Space asked for is ahead of this.
      model.filter { try await $0.contextTicked($1, context: .independent) }
      try await until { model.filters.contexts.count != had }
      #expect(model.filters.date == .custom)
    }
    try await spaceLeavesItOn(from)
    let day = try #require(model.shown?.feed.days.last?.day)
    model.filter { try await $0.withRange($1, side: .from, day: day) }
    try await until { !model.filters.from.isEmpty && !panel.all(NSDatePicker.self).isEmpty }
    let pickers = panel.all(NSDatePicker.self)
    #expect(pickers.count == 1)
    try await spaceLeavesItOn(try #require(pickers.first))
  }
}
