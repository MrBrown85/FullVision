import AppKit
import Foundation
import SwiftUI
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
    try serve((1...120).map { Note("Note \($0).", minute: 1000 - $0) })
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
    try serve([Note("A secret.", type: "concern"), Note("Said aloud.", minute: 1)], hasOther: true)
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
    try serve([Note("A secret.", type: "concern")])
    let desk = try await mac.signedIn()
    let model = ObservationsModel(desk, try #require(desk.classId))
    try await model.read()
    let covered = try #require(model.cards.first)
    #expect(covered.text.isEmpty && model.isCovered(covered))
    model.toggle(covered)
    #expect(model.isCovered(covered))
    try await model.read()
    let open = try #require(model.cards.first)
    #expect(open.text == "A secret." && !model.isCovered(open))
    model.toggle(open)
    #expect(model.cards.first?.text == "A secret." && model.isCovered(open))
  }

  @Test func aClassWithNoneSaysSo() async throws {
    try serve([])
    let page = PageInWindow(try await mac.signedIn(), at: Self.here)
    defer { page.close() }
    let empty = try #require(try await page.rules().feed.empty)
    try await page.shows(empty.title)
    #expect(empty.title == "No Observations Yet" && page.has(empty.hint) && !page.spoken.canPress(Shared.tryAgain))
    // Fails until the made Swift hands a rule its empty values: no date chosen must not count as a filter.
    #expect(try await !page.rules().isFiltered)
  }

  @Test func aClassThatDidNotLoadCanBeTriedAgain() async throws {
    try serve([Note("Here at last.")])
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
    try serve([], total: 600)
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
    try serve([], hasOther: true)
    let page = PageInWindow(try await mac.signedIn(), at: Self.here)
    defer { page.close() }
    try await page.shows("No Observations Yet")
    try serve([Note("The newest.")], hasOther: true, total: 600)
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
    try serve([Note("The newest.")], hasOther: true, total: 600)
    try answerOlder()
    mac.server.hold("get_observations")
    let page = PageInWindow(try await mac.signedIn(), at: Self.here)
    defer { page.close() }
    try await page.shows("The newest.")
    let first = try #require(page.desk.classId)
    try serve([Note("Only in the second.")], hasOther: true)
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
    try serve([Note("Only in the first.")], hasOther: true)
    let page = PageInWindow(try await mac.signedIn(), at: Self.here)
    defer { page.close() }
    try await page.shows("Only in the first.")
    try serve([Note("Only in the second.")], hasOther: true)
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

  @Test func addObservationOpensItsBoxAndTheNoteJoinsTheFeed() async throws {
    // A small class, and its internet gone: what is added waits on this Mac, and shows.
    try serve([Note("The one before.")])
    let desk = try await mac.signedIn()
    let page = PageInWindow(desk, at: Self.here)
    defer { page.close() }
    try await page.shows("The one before.")
    mac.goOffline()
    // The box opens on the note that waited, the one way a test has into it.
    let classId = try #require(page.desk.classId)
    let about = Rules.Subject(classId: classId, studentIds: [], workId: nil, canChange: true)
    let note = try #require(await Observing.open(about, page.desk))
    let student = try #require(note.shown.everyone.first { !$0.flagged })
    note.change { ($0.studentIds, $0.text, $0.note.type) = ([student.id], "Lent a hand.", .concern) }
    // The second press of a double opens no second one.
    try page.spoken.press(Labels.addObservation)
    try page.spoken.press(Labels.addObservation)
    let window = page.spoken.window
    try await soon { (window.attachedSheet?.firstResponder as? NoteText)?.string == "Lent a hand." }
    try page.spoken.press(Labels.add)
    let flag = "\(Labels.flag) \(student.shortName)"
    try await soon { page.spoken.canPress(flag) }
    try page.spoken.press(flag)
    try await soon { window.attachedSheet == nil }
    try await page.shows(try await page.desk.door.rules.flaggedWords([student]))
    try page.spoken.press(Shared.undo)
    #expect(try await page.rules().feed.days.first?.cards.first?.name == student.name)
    // It is a concern, so its words wait too.
    try await soon { page.spoken.canPress("\(Shared.show) Note About \(student.name)") }
    #expect(!page.has("Lent a hand."))
    try await soon { try await !isFlagged(student, desk) }
  }

  // Its ten seconds can end as the teacher presses.
  @Test func undoIsKeptWhenItsMessageGoesAsItIsPressed() async throws {
    try serve([])
    let desk = try await mac.signedIn()
    let (page, model) = try alone(desk)
    defer { page.close() }
    let about = Rules.Subject(classId: model.classId, studentIds: [], workId: nil, canChange: true)
    let note = try #require(await Observing.open(about, desk))
    let student = try #require(note.shown.everyone.first { !$0.flagged })
    note.flag(student)
    try await soon { note.isDone }
    #expect(try await isFlagged(student, desk))
    await model.added(note)
    try await soon { page.spoken.canPress(Shared.undo) }
    try page.spoken.press(Shared.undo)
    model.forgetFlagged()
    try await soon { try await !isFlagged(student, desk) }
  }

  @Test func theLinkOpensTodaysPageOnThisClass() async throws {
    try serve([])
    let page = PageInWindow(try await mac.signedIn(), at: Self.here)
    defer { page.close() }
    try await page.shows(Labels.searchAndEdit)
    try page.spoken.press(Labels.searchAndEdit)
    #expect(page.opened == ["https://fullvision.ca/observations?course=\(try #require(page.desk.classId).rawValue)"])
  }
}

extension ObservationsTests {
  /// `until`, saying which line ran out of time.
  private func soon(_ at: SourceLocation = #_sourceLocation, _ isSo: () async throws -> Bool) async throws {
    for _ in 0..<1000 {
      if try await isSo() { return }
      try await Task.sleep(for: .milliseconds(20))
    }
    Issue.record("It never came.", sourceLocation: at)
  }

  /// The page by itself, on a model the test holds: a wait asks the model, not a window full of notes.
  private func alone(_ desk: Desk) throws -> (PageInWindow, ObservationsModel) {
    let model = ObservationsModel(desk, try #require(desk.classId))
    return (PageInWindow(desk, showing: ObservationsFeed(model: model)), model)
  }

  private func isFlagged(_ student: Door.Student, _ desk: Desk) async throws -> Bool {
    let students = try await desk.door.readStudents(try #require(desk.classId), order: .lastName)
    return try #require(students.first { $0.id == student.id }).flagged
  }

  private struct Note {
    let text: String
    let type: String
    let minute: Int
    init(_ text: String, type: String = "strength", minute: Int = 0) {
      (self.text, self.type, self.minute) = (text, type, minute)
    }
  }

  /// The stand-in server's class with these notes, each about the next of its students. `total` when it has older ones.
  private func serve(_ notes: [Note], hasOther: Bool = false, total: Int? = nil) throws {
    let one = try OneClassChanged()
    let rows = try rows(notes)
    let kept = try Data(contentsOf: OneMac.pack.appending(path: "answers.json"))
    let answers = try #require(JSONSerialization.jsonObject(with: kept) as? [String: Any])
    var bundle = try #require(answers["get_class_bundle"] as? [String: Any])
    let served: [String: Any] = ["observations": rows, "follow_ups": [Any](), "total": total ?? rows.count]
    bundle["observations"] = served
    mac.server.answer("get_class_bundle", bundle)
    mac.server.answer("list_teacher_courses", [one.course] + (hasOther ? [one.another(2, "Another Class")] : []))
  }

  private func rows(_ notes: [Note], from: Int = 0) throws -> [[String: Any]] {
    let students = try OneClassChanged().list("students").compactMap { $0["enrollment_id"] }
    let start = Date(timeIntervalSince1970: 1_796_148_000)
    return notes.enumerated().map { index, note in
      let time = start.addingTimeInterval(Double(note.minute) * 60).ISO8601Format()
      return [
        "id": String(format: "0b000000-0000-4000-8000-%012d", from + index), "body": note.text,
        "sentiment": note.type, "created_at": time, "observed_at": time,
        "enrollment_ids": [students[index % students.count]],
      ]
    }
  }

  /// How often the server was asked for older notes.
  private var asks: Int { mac.server.count("get_observations") }
  private func refuseOlder() { mac.server.refuse("get_observations", 500, #"{"message":"Failed to fetch"}"#) }
  private func answerOlder() throws {
    mac.server.allow("get_observations")
    let older = try rows([Note("Long ago.", minute: -9000)], from: 900)
    mac.server.answer("get_observations", ["observations": older, "follow_ups": [Any](), "has_more": false])
  }
}
