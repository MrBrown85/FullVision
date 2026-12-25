import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.ObservationsLabels

/// The Observations page on the Mac, its first step: the feed to read (docs/plans/observations-bulletins-parity.md).
@MainActor @Suite(.inTime)
struct ObservationsTests {
  private let mac: OneMac
  private static let here = Place.page(.observations)
  init() throws { mac = try OneMac() }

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

  // The class on screen stays until the next is ready (Colin, Dec 24 2026): never one's notes under the other's name.
  @Test func anotherClassShowsNothingOfTheLast() async throws {
    try mac.serve([Note("Only in the first.")], hasOther: true)
    let page = PageInWindow(try await mac.signedIn(), at: Self.here)
    defer { page.close() }
    try await page.shows("Only in the first.")
    try mac.serve([Note("Only in the second.")], hasOther: true)
    mac.server.hold("get_class_bundle")
    let next = try #require(page.desk.classes.map(\.id).first { $0 != page.desk.classId })
    let asked = mac.server.count("get_class_bundle")
    let opening = Task { await page.desk.openClass(next) }
    try await until { mac.server.count("get_class_bundle") > asked }
    #expect(page.desk.classId != next && page.has("Only in the first."))
    mac.server.letGo("get_class_bundle")
    await opening.value
    #expect(page.desk.classId == next && !page.has("No Observations Yet"))
    try await page.shows("Only in the second.")
    #expect(!page.has("Only in the first."))
  }
}

extension ObservationsTests {
  private func answerOlder() throws {
    mac.server.allow("get_observations")
    let older = try mac.rows([Note("Long ago.", minute: -9000)], from: 900)
    mac.server.answer("get_observations", ["observations": older, "follow_ups": [Any](), "has_more": false])
  }
}
