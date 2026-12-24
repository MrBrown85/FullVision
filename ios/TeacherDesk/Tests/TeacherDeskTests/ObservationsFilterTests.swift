import AppKit
import Foundation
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
  private func page() async throws -> (ObservationsInWindow, ObservationsModel) {
    let page = try await ObservationsInWindow.demo(mac)
    try await page.shows(Labels.showMore)
    return (page, try #require(page.model))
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
    model.search = "  LAB skills "
    #expect(model.limit == ObservationsModel.step)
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
    #expect(Set(model.filters.types) == [.growth, .strength] && model.filters.search == "lab")
    model.filter { try await $0.cleared($1) }
    try await settled(model) { $0.contexts.isEmpty }
    #expect(model.filters.types.isEmpty && model.filters.search == "lab")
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
    let (page, model) = try await page()
    defer { page.close() }
    model.search = "lab"
    model.filter(type: .growth)
    try await settled(model) { $0.types == [.growth] }
    page.desk.place = .page(.gradebook)
    try await until { !page.has(Labels.addObservation) }
    page.desk.place = .page(.observations)
    try await page.shows(Labels.showMore)
    let again = try #require(page.model)
    #expect(again !== model && again.filters.types.isEmpty && again.search.isEmpty)
  }
}
