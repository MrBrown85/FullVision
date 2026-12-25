import AppKit
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.ObservationsLabels

/// Writing, changing and deleting a note on Observations (docs/plans/observations-bulletins-parity.md C, G, H and J).
@MainActor
struct ObservationsWriteTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  @Test func aNoteFromTheBoxJoinsTheFeedAndTheBoxIsReadyForTheNext() async throws {
    // A small class, and its internet gone: what is added waits on this Mac, and shows.
    try mac.serve([Note("The one before.")])
    let desk = try await mac.signedIn()
    let (page, model) = try alone(desk)
    defer { page.close() }
    try await page.shows("The one before.")
    try await soon { model.note != nil }
    mac.goOffline()
    let note = try #require(model.note)
    let student = try #require(note.shown.everyone.first { !$0.flagged })
    model.pick([student.id], isAdding: false)
    try await soon { note.draft.studentIds == [student.id] }
    note.change { ($0.text, $0.note.type) = ("Lent a hand.", .concern) }
    try await soon { page.spoken.canPress(Labels.add) }
    try page.spoken.press(Labels.add)
    let flag = "\(Labels.flag) \(student.shortName)"
    try await soon { page.spoken.canPress(flag) }
    // Empty for the next, and the feed still on the student picked in the list.
    #expect(note.draft.text.isEmpty && note.draft.studentIds.isEmpty && model.filters.students == [student.id])
    try page.spoken.press(flag)
    try await page.shows(try await desk.door.rules.flaggedWords([student]))
    try page.spoken.press(Shared.undo)
    // It is a concern, so its words wait too.
    try await soon { page.spoken.canPress("\(Shared.show) Note About \(student.name)") }
    #expect(!page.has("Lent a hand."))
    try await soon { try await !isFlagged(student, desk) }
    #expect(model.observed[student.id]?.text == "Today")
  }

  // Its ten seconds can end as the teacher presses.
  @Test func undoIsKeptWhenItsMessageGoesAsItIsPressed() async throws {
    try mac.serve([])
    let desk = try await mac.signedIn()
    let (page, model) = try alone(desk)
    defer { page.close() }
    try await soon { model.note != nil }
    let note = try #require(model.note)
    let student = try #require(note.shown.everyone.first { !$0.flagged })
    note.flag(student)
    try await soon { page.spoken.canPress(Shared.undo) }
    #expect(try await isFlagged(student, desk))
    try page.spoken.press(Shared.undo)
    model.forgetFlagged()
    try await soon { try await !isFlagged(student, desk) }
  }

  // G9 G10 G13 G15: a private note's words wait for Show in the window too, and nothing is saved until Save.
  @Test func anEditIsSavedAtSaveAndShowsNoPrivateWords() async throws {
    try mac.serve([Note("A secret.", type: "concern"), Note("Another's.", minute: 1)])
    let desk = try await mac.signedIn()
    let (page, model) = try alone(desk)
    defer { page.close() }
    try await soon { model.cards.count == 2 }
    let card = try #require(model.cards.first { $0.isCovered })
    let opens = "\(Labels.editFor) \(card.name)"
    try await soon { page.spoken.canPress(opens) }
    try page.spoken.press(opens)
    let window = page.spoken.window
    try await soon { window.attachedSheet != nil && page.has(Shared.hidden) }
    #expect(!page.has("secret"))
    model.acts.editing?.now.text = "Changed, then left."
    try page.spoken.press(Shared.cancel)
    try await soon { window.attachedSheet == nil }
    model.acts.toggle(card)
    try await page.shows("A secret.")
    model.acts.edit(try #require(model.cards.first { $0.key == card.key }))
    // What is read is the edit window from when it is there until it has gone. Saved sooner, on a busy Mac it was not
    // there yet, which looked like gone, and then it was read in place of the page (Dec 24 2026).
    try await soon { window.attachedSheet != nil && model.acts.editing != nil }
    model.acts.editing?.now.text = "Put another way."
    model.acts.editing?.save()
    try await soon { window.attachedSheet == nil }
    try await page.shows("Put another way.")
    #expect(page.has("Another's.") && !page.has("A secret."))
    try await until { mac.server.count("update_observation") == 1 }
  }

  // H3 H4 H9 J1 J2 J3 J4: a follow-up closes a concern, a delete asks about it, and Undo brings both back.
  @Test func aFollowUpClosesAConcernAndADeleteCanBeUndone() async throws {
    let (_, model) = try await PageInWindow.filtering(mac)
    let (acts, door) = (model.acts, model.desk.door)
    model.flipConcerns()
    try await until { model.filters.openConcerns && model.cards.allSatisfy(\.isOpenConcern) }
    let card = try #require(model.cards.first)
    let open = try #require(model.shown?.feed.concerns)
    acts.followUp(card, nil)
    try await until { acts.following != nil }
    let one = try #require(acts.following)
    #expect(one.line.isEmpty && !one.canSave)
    one.now = Door.FollowUpWords(kind: .resolved, text: "Sorted out.")
    one.save { acts.saved(one, $0) }
    try await until { model.shown?.feed.concerns == open - 1 }
    // It stays until the feed is next filtered, its list open and its words as private as the note's.
    let now = try #require(model.cards.first { $0.key == card.key })
    #expect(now.followUps.isResolved && acts.isListOpen(now) && now.followUps.list.last?.text.isEmpty == true)

    acts.remove(NoteCopy(now), followUps: now.followUps.list.count)
    try await until { acts.asked != nil }
    await acts.delete(try #require(acts.asked).copy)
    try await until { !model.cards.contains { $0.key == card.key } }
    try await door.undoDelete()
    model.showAll()
    model.pick([card.studentId], isAdding: false)
    try await until { model.cards.first { $0.key == card.key }?.followUps.isResolved == true }
    await acts.delete(NoteCopy(now))
    try await door.deleteForGood()
    try await door.undoDelete()
    try await model.read()
    #expect(!model.cards.contains { $0.key == card.key })
  }

  private func isFlagged(_ student: Door.Student, _ desk: Desk) async throws -> Bool {
    let students = try await desk.door.readStudents(try #require(desk.classId), order: .lastName)
    return try #require(students.first { $0.id == student.id }).flagged
  }
}
