import AppKit
import Foundation
import SwiftUI
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.ObservationsLabels

/// Search and the filters over the Observations feed. What each lets through is the page rules' own
/// (features/observations/tests/filters.test.ts): here, that the Mac asks for it and shows the answer.
@MainActor
struct ObservationsFilterTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  /// The page, once its first notes are up.
  private func page() async throws -> (PageInWindow, ObservationsModel) {
    let desk = try await PageInWindow.demoDesk(mac)
    let model = ObservationsModel(desk, try #require(desk.classId))
    let page = PageInWindow(desk, showing: ObservationsFeed(model: model))
    try await page.shows(Labels.showMore)
    return (page, model)
  }

  /// Waits for the feed to be read with what is now chosen.
  private func settled(_ model: ObservationsModel, _ isSo: @escaping (Rules.NoteFilters) -> Bool) async throws {
    try await until { isSo(model.filters) }
    try await model.read()
  }

  @Test func searchFindsByWordAndStartsAtTheNewest() async throws {
    let (page, model) = try await page()
    defer { page.close() }
    model.showMore()
    try await until { model.limit == 100 }
    model.search = "  LAB skills "
    #expect(model.limit == nil)
    try await model.read()
    #expect(!model.cards.isEmpty)
    #expect(model.cards.allSatisfy { $0.isCovered || $0.text.localizedCaseInsensitiveContains("lab skills") })
    model.search = "no note says this"
    try await page.shows("No Matching Observations")
    try page.spoken.press(Labels.clearSearch)
    try await page.shows(Labels.showMore)
    #expect(model.search.isEmpty)
  }

  // A search can't be used to learn what a covered note says.
  @Test func aCoveredNoteIsNotFoundByItsWords() async throws {
    let (page, model) = try await page()
    defer { page.close() }
    let secret = try #require(model.cards.first { $0.isCovered })
    model.toggle(secret)
    try await model.read()
    let words = try #require(model.cards.first { $0.key == secret.key }).text
    #expect(!words.isEmpty)
    model.search = words
    try await model.read()
    #expect(model.cards.contains { $0.key == secret.key })
    model.toggle(secret)
    try await model.read()
    #expect(!model.cards.contains { $0.key == secret.key })
  }

  @Test func openConcernsShowsOnlyThoseAndLetsGo() async throws {
    let (page, model) = try await page()
    defer { page.close() }
    let count = try #require(model.shown?.feed.concerns)
    #expect(count > 0 && page.has("\(Int(count))"))
    model.isPreviewing = true
    model.showConcerns(true)
    try await settled(model) { $0.openConcerns }
    #expect(!model.cards.isEmpty && model.cards.allSatisfy(\.isOpenConcern) && !model.isPreviewing)
    // It is not one of Filter's.
    #expect(model.shown?.isFiltered == false && model.shown?.chips.isEmpty == true)
    model.showConcerns(false)
    try await settled(model) { !$0.openConcerns }
    #expect(model.cards.contains { !$0.isOpenConcern })
  }

  @Test func aCardsTypeAndTagFilterByThemselvesAndAChipTakesEachOff() async throws {
    let (page, model) = try await page()
    defer { page.close() }
    try page.spoken.press("\(Labels.filterBy) Growth")
    try await settled(model) { $0.types == [.growth] }
    #expect(!model.cards.isEmpty && model.cards.allSatisfy { $0.type == .growth })
    let tag = try #require(model.cards.lazy.flatMap(\.tags).first)
    model.filter(tag: tag.id)
    try await settled(model) { $0.tags == [tag.id] }
    #expect(!model.cards.isEmpty)
    #expect(model.cards.allSatisfy { card in card.type == .growth && card.tags.contains { $0.id == tag.id } })
    #expect(model.shown?.isFiltered == true)
    try await page.shows("\(Labels.removeFilter): \(tag.name)")
    try page.spoken.press("\(Labels.removeFilter): \(tag.name)")
    try await settled(model) { $0.tags.isEmpty }
    #expect(model.filters.types == [.growth])
    try await page.shows("\(Labels.removeFilter): Growth")
    try page.spoken.press("\(Labels.removeFilter): Growth")
    try await settled(model) { $0.types.isEmpty }
    #expect(model.shown?.chips.isEmpty == true)
  }

  // Each is asked before the last has answered, with a search typed as they go.
  @Test func quickChangesAreAllKept() async throws {
    let (page, model) = try await page()
    defer { page.close() }
    model.filter(type: .growth)
    model.filter(type: .strength)
    model.search = "lab"
    model.filter { try await $0.contextTicked($1, context: .independent) }
    try await settled(model) { $0.contexts == [.independent] }
    try await page.shows("\(Labels.removeFilter): 2 types")
    #expect(Set(model.filters.types) == [.growth, .strength] && model.filters.search == "lab")
    // Two chips, the second pressed before the page is read again.
    try page.spoken.press("\(Labels.removeFilter): 2 types")
    try page.spoken.press("\(Labels.removeFilter): Independent")
    try await settled(model) { $0.contexts.isEmpty }
    #expect(model.filters.types.isEmpty && model.filters.search == "lab")
    model.filter(type: .growth)
    model.filter { try await $0.cleared($1) }
    model.filter(type: .note)
    try await settled(model) { $0.types == [.note] }
    #expect(model.filters.search == "lab")
  }

  @Test func spaceTicksABoxOnceAndFromBringsItsDate() async throws {
    let (page, model) = try await page()
    defer { page.close() }
    let shows = NotificationCenter.default.addObserver(forName: NSPopover.willShowNotification, object: nil, queue: nil)
    {
      nonisolated(unsafe) let popover = $0.object as? NSPopover
      // Whoever is using this Mac would shut it with a click anywhere.
      MainActor.assumeIsolated { popover?.behavior = .applicationDefined }
    }
    defer { NotificationCenter.default.removeObserver(shows) }
    try page.spoken.press(Labels.filter)
    func all<Part: NSView>(_ part: Part.Type) -> [Part] {
      page.spoken.window.childWindows?.flatMap { $0.contentView?.all(part) ?? [] } ?? []
    }
    try await until { (all(NSOutlineView.self).first?.numberOfRows ?? 0) > 1 }
    let list = try #require(all(NSOutlineView.self).first)
    let window = try #require(list.window)
    window.makeFirstResponder(list)
    list.selectRowIndexes([1], byExtendingSelection: false)
    let space = try #require(
      NSEvent.keyEvent(
        with: .keyDown, location: .zero, modifierFlags: [], timestamp: 0, windowNumber: window.windowNumber,
        context: nil,
        characters: " ", charactersIgnoringModifiers: " ", isARepeat: false, keyCode: 49))
    window.sendEvent(space)
    try await until { model.filters.tags.count == 1 }
    // A second answer to the same key would be waiting behind this, and would have taken it off.
    model.filter { try await $0.withDate($1, choice: .custom) }
    try await until { model.filters.date == .custom }
    #expect(model.filters.tags.count == 1)

    list.scrollRowToVisible(list.numberOfRows - 1)
    func from() -> NSButton? {
      all(NSButton.self).first { $0.title == Labels.from || $0.accessibilityLabel() == Labels.from }
    }
    try await until { from() != nil }
    #expect(all(NSDatePicker.self).isEmpty)
    let tick = try #require(from())
    tick.sendAction(tick.action, to: tick.target)
    try await until { !model.filters.from.isEmpty && !all(NSDatePicker.self).isEmpty }
    #expect(all(NSDatePicker.self).map { $0.accessibilityLabel() } == [Labels.from])
  }

  // With the keyboard on a chip, taking it off goes to the next, then to Filter. A press by the pointer moves nothing.
  @Test func takingAChipOffKeepsTheKeyboardInTheRow() async throws {
    let (page, model) = try await page()
    defer { page.close() }
    model.filter(type: .growth)
    model.filter { try await $0.contextTicked($1, context: .independent) }
    let (type, context) = ("\(Labels.removeFilter): Growth", "\(Labels.removeFilter): Independent")
    try await page.shows(context)
    // Not by Tab, which passes buttons by unless the Mac is set to stop at them.
    try page.putKeyboard(on: type)
    try await until { page.keyboardOn == type }
    try page.spoken.key(" ", 49)
    try await until { page.keyboardOn == context }
    try page.spoken.key(" ", 49)
    try await until { page.keyboardOn == Labels.filter }
    model.filter(type: .growth)
    try await page.shows(type)
    try page.spoken.press(type)
    try await until { !page.has(type) }
    #expect(page.keyboardOn == Labels.filter)
  }

  @Test func datesAreOneAtATimeAndARangeIsKept() async throws {
    let (page, model) = try await page()
    defer { page.close() }
    model.filter { try await $0.withDate($1, choice: .week) }
    try await settled(model) { $0.date == .week }
    model.filter { try await $0.withDate($1, choice: .custom) }
    try await settled(model) { $0.date == .custom }
    let day = try #require(model.shown?.feed.days.last?.day)
    model.filter { try await $0.withRange($1, side: .from, day: day) }
    model.filter { try await $0.withRange($1, side: .to, day: day) }
    try await settled(model) { $0.from == day && $0.to == day }
    #expect(model.shown?.feed.days.map(\.day) == [day])
  }

  // Leaving is the way out of every filter.
  @Test func theNextVisitStartsWithNone() async throws {
    let page = try await PageInWindow.demo(mac, at: .page(.observations))
    defer { page.close() }
    try await page.shows(Labels.showMore)
    let (type, chip) = ("\(Labels.filterBy) Growth", "\(Labels.removeFilter): Growth")
    try page.spoken.press(type)
    try await until { page.spoken.canPress(chip) }
    page.desk.place = .page(.gradebook)
    try await until { !page.has(Labels.addObservation) }
    page.desk.place = .page(.observations)
    try await page.shows(Labels.showMore)
    #expect(!page.spoken.canPress(chip))
  }

  // Said once: the words stay the same at each key while nothing matches.
  @Test func aSearchThatFindsNothingIsSaid() async throws {
    let (page, model) = try await page()
    defer { page.close() }
    #expect(model.noMatch == nil)
    var said: Set<String?> = []
    for typed in ["zqx", "zqxj", "zqxjv"] {
      model.search = typed
      try await model.read()
      said.insert(model.noMatch)
    }
    #expect(said == ["No Matching Observations. Try adjusting your search or filters."])
    model.search = ""
    try await model.read()
    #expect(model.noMatch == nil)
  }

  @Test func theMenuLinesAreDimmedElsewhereAndWhileLocked() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    desk.place = .page(.observations)
    let page = PageInWindow(desk, showing: Lines())
    defer { page.close() }
    func isLit(_ line: String) -> Bool { page.spoken.canPress(line) }
    let lines = [Labels.addObservation, Labels.searchAndEdit]
    try await until { lines.allSatisfy(isLit) }
    desk.isLeaving = true
    try await until { !lines.contains(where: isLit) }
    desk.isLeaving = false
    try await until { lines.allSatisfy(isLit) }
    desk.place = .page(.gradebook)
    try await until { !lines.contains(where: isLit) }
  }
}

/// The page's menu lines over a page that is there or not, without its own buttons of the same names.
private struct Lines: View {
  @Environment(Desk.self) private var desk

  var body: some View {
    VStack {
      ObservationsActions(desk: desk)
      if desk.place == .page(.observations), let classId = desk.classId {
        ObservationsPage(desk: desk, classId: classId).accessibilityHidden(true)
      }
    }
  }
}
