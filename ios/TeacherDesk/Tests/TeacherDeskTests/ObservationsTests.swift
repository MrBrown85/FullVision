import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.ObservationsLabels

/// The Observations page on the Mac, its first step: the feed to read (docs/plans/observations-bulletins-parity.md).
@MainActor
struct ObservationsTests {
  private let mac: OneMac
  private static let here = Place.page(.observations)
  init() throws { mac = try OneMac() }

  @Test func theFeedSaysWhatTheRulesGive() async throws {
    let (page, model) = try alone(try await PageInWindow.demoDesk(mac))
    defer { page.close() }
    let feed = try await page.rules().feed
    let day = try #require(feed.days.first { $0.cards.count > 1 })
    try await soon { model.cards.count == 50 }
    // Read once: a window of fifty notes takes a while to read out.
    try await page.shows(feed.more)
    let said = page.spoken.words
    func says(_ words: String) -> Bool { words.isEmpty || said.contains { $0.contains(words) } }
    for words in feed.days.flatMap({ [$0.name, $0.count] }) { #expect(says(words)) }
    for card in day.cards {
      let about = [card.name, card.others, card.time, card.context, card.work, card.competency, card.quoted]
      for words in about + card.tags.map(\.name) + [card.text] { #expect(says(words)) }
    }
    // The sample class's concerns are all older than its newest fifty: the private note's test has one.
    for type in ["Strength", "Growth", "Note"] { #expect(said.contains("\(Labels.filterBy) \(type)")) }
    #expect(feed.days.flatMap(\.cards).count == 50)
  }

  @Test func showMoreAddsFiftyAndTheKeyboardGoesToTheFirstOfThem() async throws {
    try mac.serve((1...120).map { Note("Note \($0).", minute: 1000 - $0) })
    let (page, model) = try alone(try await mac.signedIn())
    defer { page.close() }
    // Waits on the model, and reads the window once for each answer.
    func reads(_ count: Int, _ words: String, not others: String...) async throws {
      try await soon { model.cards.count == count }
      try await page.shows(words)
      let said = page.spoken.words
      #expect(said.contains { $0.contains("Note \(count).") })
      for other in others { #expect(!said.contains { $0.contains(other) }) }
    }
    try await reads(50, "Showing the newest 50 of 120.", not: "Note 51.")
    try page.spoken.press(Labels.showMore)
    try await reads(100, "Showing the newest 100 of 120.", not: "Note 101.")
    let first = model.cards[50]
    #expect(first.text == "Note 51.")
    try await soon { page.keyboardOn == first.name }
    try page.spoken.press(Labels.showMore)
    try await reads(120, "Note 120.", not: "Showing the newest")
  }

  // Covered until pressed, and again on every way back to the page.
  @Test func aPrivateNoteIsCoveredUntilItIsAskedForAndAfterLeaving() async throws {
    try mac.serve([Note("A secret.", type: "concern"), Note("Said aloud.", minute: 1)], hasOther: true)
    let page = PageInWindow(try await mac.signedIn(), at: Self.here)
    defer { page.close() }
    let (desk, first) = (page.desk, try #require(page.desk.classId))
    let name = try #require(try await page.rules().feed.days.first?.cards.first { $0.isCovered }).name
    let (show, hide) = ("\(Shared.show) Note About \(name)", "\(Shared.hide) Note About \(name)")
    func isCovered(_ at: SourceLocation = #_sourceLocation) async throws {
      try await page.shows(Shared.hidden, at)
      #expect(!page.has("secret"), sourceLocation: at)
      try await soon(at) { page.spoken.canPress(show) }
      #expect(!page.has("secret") && !page.spoken.canPress(hide), sourceLocation: at)
    }
    func uncover() async throws {
      try page.spoken.press(show)
      try await page.shows("A secret.")
      #expect(!page.has(Shared.hidden))
    }
    try await isCovered()
    #expect(page.has("Said aloud.") && page.spoken.words.contains("\(Labels.filterBy) Concern"))
    try await uncover()
    try page.spoken.press(hide)
    try await isCovered()

    try await uncover()
    desk.place = .page(.gradebook)
    try await until { !page.has("secret") }
    desk.place = Self.here
    try await isCovered()

    try await uncover()
    let other = try #require(desk.classes.map(\.id).first { $0 != first })
    await desk.openClass(other)
    try await until { !page.has("secret") }
    await desk.openClass(first)
    try await isCovered()
  }

  // The words go as Hide is pressed, not when the page has been read again.
  @Test func hideDoesNotWaitForARead() async throws {
    try mac.serve([Note("A secret.", type: "concern")])
    let desk = try await mac.signedIn()
    let model = ObservationsModel(desk, try #require(desk.classId))
    try await model.read()
    let covered = try #require(model.cards.first)
    #expect(covered.text.isEmpty && model.acts.isCovered(covered))
    model.acts.toggle(covered)
    #expect(model.acts.isCovered(covered))
    try await model.read()
    let open = try #require(model.cards.first)
    #expect(open.text == "A secret." && !model.acts.isCovered(open))
    model.acts.toggle(open)
    #expect(model.cards.first?.text == "A secret." && model.acts.isCovered(open))
  }

  @Test func aClassWithNoneSaysSo() async throws {
    try mac.serve([])
    let page = PageInWindow(try await mac.signedIn(), at: Self.here)
    defer { page.close() }
    let empty = try #require(try await page.rules().feed.empty)
    try await page.shows(empty.title)
    #expect(empty.title == "No Observations Yet" && page.has(empty.hint) && !page.spoken.canPress(Shared.tryAgain))
    // Fails until the made Swift hands a rule its empty values: no date chosen must not count as a filter.
    #expect(try await !page.rules().isFiltered)
  }

  @Test func aClassThatDidNotLoadCanBeTriedAgain() async throws {
    try mac.serve([Note("Here at last.")])
    mac.server.refuse("get_class_bundle", 500, #"{"message":"Failed to fetch"}"#)
    let page = PageInWindow(try await mac.signedIn(), at: Self.here)
    defer { page.close() }
    try await page.shows("Observations Didn’t Load")
    #expect(!page.has("No Observations Yet"))
    mac.server.allow("get_class_bundle")
    try page.spoken.press(Shared.tryAgain)
    try await page.shows("Here at last.")
    #expect(!page.has("Didn’t Load"))
  }

  // Once each visit, not on a redraw, and again on Try Again. The class asks for itself once as it loads.
  @Test func olderNotesAreAskedForOnceEachVisit() async throws {
    try mac.serve([], total: 600)
    refuseOlder()
    let desk = try await mac.signedIn()
    try await until { asks == 1 && !desk.isLocked }
    let page = PageInWindow(desk, at: Self.here)
    defer { page.close() }
    try await until { asks == 2 }
    // Never that there are none, while older ones are owed.
    try await page.shows("Observations Didn’t Load")
    #expect(!page.has("No Observations Yet"))
    desk.place = .page(.gradebook)
    try await until { !page.has("Observations Didn’t Load") }
    desk.place = Self.here
    try await until { asks == 3 }
    // Refused: an ask made while it was still out would join it.
    try await page.shows("Observations Didn’t Load")
    // A visit of its own, read again and again.
    let visit = ObservationsModel(desk, try #require(desk.classId))
    for _ in 0..<4 {
      visit.showMore()
      try? await visit.read()
    }
    #expect(asks == 4)
    try await page.shows("Observations Didn’t Load")
    try answerOlder()
    try page.spoken.press(Shared.tryAgain)
    try await page.shows("Long ago.")
    #expect(asks > 4)
  }

  @Test func olderNotesWaitForTheClass() async throws {
    try mac.serve([], hasOther: true)
    let page = PageInWindow(try await mac.signedIn(), at: Self.here)
    defer { page.close() }
    try await page.shows("No Observations Yet")
    try mac.serve([Note("The newest.")], hasOther: true, total: 600)
    try answerOlder()
    mac.server.hold("get_class_bundle")
    let next = try #require(page.desk.classes.map(\.id).first { $0 != page.desk.classId })
    let opening = Task { await page.desk.openClass(next) }
    try await until { page.desk.classId == next }
    let visit = ObservationsModel(page.desk, next)
    for _ in 0..<3 { try await visit.read() }
    #expect(asks == 0)
    mac.server.letGo("get_class_bundle")
    await opening.value
    try await page.shows("Long ago.")
  }

  @Test func olderNotesOfTheLastClassNeverShowOnTheNext() async throws {
    try mac.serve([Note("The newest.")], hasOther: true, total: 600)
    try answerOlder()
    mac.server.hold("get_observations")
    let page = PageInWindow(try await mac.signedIn(), at: Self.here)
    defer { page.close() }
    try await page.shows("The newest.")
    let first = try #require(page.desk.classId)
    try mac.serve([Note("Only in the second.")], hasOther: true)
    await page.desk.openClass(try #require(page.desk.classes.map(\.id).first { $0 != first }))
    try await page.shows("Only in the second.")
    mac.server.letGo("get_observations")
    let model = ObservationsModel(page.desk, first)
    try await until {
      try await model.read()
      return model.cards.contains { $0.text == "Long ago." }
    }
    let now = ObservationsModel(page.desk, try #require(page.desk.classId))
    try await now.read()
    #expect(now.cards.map(\.text) == ["Only in the second."])
    #expect(page.has("Only in the second.") && !page.has("Long ago.") && !page.has("The newest."))
  }

  @Test func anotherClassShowsNothingOfTheLast() async throws {
    try mac.serve([Note("Only in the first.")], hasOther: true)
    let page = PageInWindow(try await mac.signedIn(), at: Self.here)
    defer { page.close() }
    try await page.shows("Only in the first.")
    try mac.serve([Note("Only in the second.")], hasOther: true)
    mac.server.hold("get_class_bundle")
    let next = try #require(page.desk.classes.map(\.id).first { $0 != page.desk.classId })
    let opening = Task { await page.desk.openClass(next) }
    try await until { page.desk.classId == next }
    try await until { !page.has("Only in the first.") }
    #expect(!page.has("No Observations Yet"))
    mac.server.letGo("get_class_bundle")
    await opening.value
    try await page.shows("Only in the second.")
    #expect(!page.has("Only in the first."))
  }
}

extension ObservationsTests {
  /// How often the server was asked for older notes.
  private var asks: Int { mac.server.count("get_observations") }
  private func refuseOlder() { mac.server.refuse("get_observations", 500, #"{"message":"Failed to fetch"}"#) }
  private func answerOlder() throws {
    mac.server.allow("get_observations")
    let older = try mac.rows([Note("Long ago.", minute: -9000)], from: 900)
    mac.server.answer("get_observations", ["observations": older, "follow_ups": [Any](), "has_more": false])
  }
}
