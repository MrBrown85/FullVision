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

  /// Waits for the feed to be read with what is now chosen.
  private func settled(_ model: ObservationsModel, _ isSo: @escaping (Rules.NoteFilters) -> Bool) async throws {
    try await until { isSo(model.filters) }
    try await model.read()
  }

  @Test func searchFindsByWordAndStartsAtTheNewest() async throws {
    let (page, model) = try await PageInWindow.filtering(mac, all: true)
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
    let (page, model) = try await PageInWindow.filtering(mac)
    defer { page.close() }
    let secret = try #require(model.cards.first { $0.isCovered })
    model.acts.toggle(secret)
    try await model.read()
    let words = try #require(model.cards.first { $0.key == secret.key }).text
    #expect(!words.isEmpty)
    model.search = words
    try await model.read()
    #expect(model.cards.contains { $0.key == secret.key })
    model.acts.toggle(secret)
    try await model.read()
    #expect(!model.cards.contains { $0.key == secret.key })
  }

  @Test func openConcernsShowsOnlyThoseAndLetsGo() async throws {
    let (page, model) = try await PageInWindow.filtering(mac)
    defer { page.close() }
    let count = try #require(model.shown?.feed.concerns)
    #expect(count > 0 && page.has("\(Int(count))"))
    model.isPreviewing = true
    model.flipConcerns()
    try await settled(model) { $0.openConcerns }
    #expect(!model.cards.isEmpty && model.cards.allSatisfy(\.isOpenConcern) && !model.isPreviewing)
    // It is not one of Filter's.
    #expect(model.shown?.isFiltered == false && model.shown?.chips.isEmpty == true)
    model.showAll()
    try await settled(model) { !$0.openConcerns }
    #expect(model.cards.contains { !$0.isOpenConcern })
  }

  @Test func aCardsTypeAndTagFilterByThemselvesAndAChipTakesEachOff() async throws {
    let (page, model) = try await PageInWindow.filtering(mac)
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
    let (page, model) = try await PageInWindow.filtering(mac)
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

  // D24: to Filter where Keyboard Navigation is on. Where it is off, Search keeps it, and what is typed there.
  @Test func takingAChipOffFollowsTheMacsKeyboardSetting() async throws {
    let (page, model) = try await PageInWindow.filtering(mac)
    defer { page.close() }
    model.filter(type: .growth)
    model.filter { try await $0.contextTicked($1, context: .independent) }
    let chips = ["\(Labels.removeFilter): Growth", "\(Labels.removeFilter): Independent"]
    try await page.shows(chips[1])
    try await page.type("la")
    // Whether or not another chip is left.
    for chip in chips {
      try page.spoken.press(chip)
      try await until { !page.has(chip) }
      if NSApp.isFullKeyboardAccessEnabled {
        try await until { page.keyboardOn == Labels.filter }
      } else {
        #expect(page.isTyping)
      }
    }
    try await page.type("b")
    #expect(page.searchBox?.stringValue == "lab" && model.search == "lab")
  }

  @Test func datesAreOneAtATimeAndARangeIsKept() async throws {
    let (page, model) = try await PageInWindow.filtering(mac)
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

  // F10: Filter is given the keyboard when the card pressed goes, and only then.
  @Test func aCardThatGoesWhenPressedSendsTheKeyboardToFilter() async throws {
    let (page, model) = try await PageInWindow.filtering(mac)
    defer { page.close() }
    model.filter(type: .growth)
    model.filter(type: .note)
    try await settled(model) { $0.types.count == 2 }
    try page.spoken.press("\(Labels.filterBy) Growth")
    try await until { model.filters.types == [.note] && model.cardsGone == 1 }
    if NSApp.isFullKeyboardAccessEnabled { try await until { page.keyboardOn == Labels.filter } }

    // This one stays, and a search that takes it away later leaves the keyboard alone.
    try page.spoken.press("\(Labels.filterBy) Note")
    try await settled(model) { $0.types.isEmpty }
    model.search = "zqx"
    try await model.read()
    #expect(model.cards.isEmpty && model.cardsGone == 1)

    // Hidden again, a private note is no longer found by its words.
    model.search = ""
    model.flipConcerns()
    try await settled(model) { $0.openConcerns }
    let secret = try #require(model.cards.first)
    model.acts.toggle(secret)
    try await model.read()
    model.search = try #require(model.cards.first { $0.key == secret.key }).text
    try await model.read()
    #expect(model.cards.contains { $0.key == secret.key } && model.cardsGone == 1)
    model.acts.toggle(secret)
    try await until { model.cardsGone == 2 }
    #expect(!model.cards.contains { $0.key == secret.key })
  }

  // A search begun before the answer to a press keeps the keyboard, whatever becomes of the card.
  @Test func aPressNeverTakesTheKeyboardFromASearch() async throws {
    let (page, model) = try await PageInWindow.filtering(mac)
    defer { page.close() }
    model.filter(type: .growth)
    model.filter(type: .note)
    try await settled(model) { $0.types.count == 2 }
    try page.spoken.press("\(Labels.filterBy) Growth")
    // No note has these, so the card goes whichever is read first.
    try await page.type("zq")
    try await settled(model) { $0.types == [.note] }
    #expect(model.cardsGone == 0 && page.isTyping)
    try await page.type("x")
    #expect(page.searchBox?.stringValue == "zqx" && model.search == "zqx")
  }

  // Leaving is the way out of every filter.
  @Test func theNextVisitStartsWithNone() async throws {
    let page = try await PageInWindow.demo(mac, at: .page(.observations), setUp: PageInWindow.fewNotes)
    defer { page.close() }
    let (type, chip) = ("\(Labels.filterBy) Growth", "\(Labels.removeFilter): Growth")
    try await page.shows(type)
    try page.spoken.press(type)
    try await until { page.spoken.canPress(chip) }
    page.desk.place = .page(.gradebook)
    try await until { !page.has(Labels.addObservation) }
    page.desk.place = .page(.observations)
    try await page.shows(type)
    #expect(!page.spoken.canPress(chip))
  }

  // The same card can be the first new one twice.
  @Test func showMoreMovesTheKeyboardAgainAfterASearch() async throws {
    let (page, model) = try await PageInWindow.filtering(mac, all: true)
    defer { page.close() }
    func showMore() async throws {
      try page.spoken.press(Labels.showMore)
      try await until { model.cards.count > 50 }
      let first = model.cards[50].name
      try await until { page.keyboardOn == first }
    }
    try await showMore()
    // The keyboard is in Search, where the teacher is typing.
    try await page.type("zqx")
    try await until { model.cards.isEmpty }
    model.search = ""
    try await until { model.cards.count == 50 }
    try await showMore()
  }

  // Said once: the words stay the same at each key while nothing matches.
  @Test func aSearchThatFindsNothingIsSaid() async throws {
    let (page, model) = try await PageInWindow.filtering(mac)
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

  // Add Observation is there on every page.
  @Test func theMenuLineIsDimmedWhileLeaving() async throws {
    let desk = try await PageInWindow.demoDesk(mac, setUp: PageInWindow.fewNotes)
    desk.place = .page(.observations)
    let page = PageInWindow(desk, showing: Lines())
    defer { page.close() }
    func isLit() -> Bool { page.spoken.canPress(Labels.addObservation) }
    try await until { isLit() }
    desk.isLeaving = true
    try await until { !isLit() }
    desk.isLeaving = false
    try await until { isLit() }
    desk.place = .page(.gradebook)
    try page.spoken.press(Labels.addObservation)
    try await until { desk.observing != nil }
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
