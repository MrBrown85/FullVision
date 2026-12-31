import Foundation
import Testing

@testable import TeacherApp
@testable import TeacherKit

/// Observe's saves (TeacherApp/Observe), in Demo Mode through the door: each is still there after the app is opened again,
/// and a delete still waiting for its Undo stands when the app is left. A save that stops partway through the students is
/// tests/teacher-pack.test.js's.
@MainActor
@Suite(.serialized, .noInternet)
struct ObserveTests {
  private let store = Store(
    url: FileManager.default.temporaryDirectory.appending(path: "\(UUID().uuidString)/store.sqlite"))!
  private let sci8 = Door.ClassId(rawValue: "sci8")

  private func demo() async throws -> Teacher {
    let teacher = Teacher(account: .nobody(), store: store)
    await teacher.startDemo()
    try #require(teacher.phase == .open)
    return teacher
  }

  /// The app opened again on the same phone.
  private func again(_ first: Teacher) async throws -> Teacher {
    let teacher = Teacher(account: first.account, store: store)
    await teacher.open()
    try #require(teacher.phase == .open)
    return teacher
  }

  private func notes(_ teacher: Teacher) async throws -> [Rules.PhoneFeedNote] {
    let all = Rules.PhoneFeedAsked(studentId: nil, type: nil, search: "", uncovered: [], limit: 500)
    return try await teacher.door.rules.readPhoneFeed(sci8, asked: all).days.flatMap(\.notes)
  }

  @Test func savesAreKeptThroughARestart() async throws {
    let first = try await demo()
    let students = try await first.door.readStudents(sci8, order: .lastName)
    let (one, two) = (students[0], students[1])
    var draft = Rules.Draft.blank(in: sci8)
    (draft.studentIds, draft.text) = ([one.id], "Led the lab !concern @\(two.firstName)")
    draft.note.context = .smallGroup
    let sent = try await first.door.rules.phoneSent(draft, keepsStarter: false)
    #expect(sent.isDone)
    #expect(sent.draft.isBlank)
    let made = try await notes(first).filter { $0.words.text == "Led the lab" }
    #expect(Set(made.map(\.card.studentId)) == [one.id, two.id])
    // A Concern: its words wait for Show, and are there all the same.
    #expect(made.allSatisfy { $0.card.isCovered })
    #expect(made.allSatisfy { $0.words.type == .concern && $0.words.context == .smallGroup })

    let hers = try #require(made.first { $0.card.studentId == one.id }?.card)
    let words = Door.NewStarter(
      text: "Led the whole lab", type: .strength, context: nil, tagIds: [Door.TagId(rawValue: "curiosity")])
    let changed = try await first.door.changeObservation(sci8, studentId: one.id, id: hers.id, words: words)
    #expect(changed == .changed)
    try await first.door.setFlagged(sci8, studentId: one.id, flagged: true)
    try await first.door.rules.skippedInSweep(sci8, studentId: two.id, isSkipped: true)

    let again = try await again(first)
    let kept = try #require(try await notes(again).first { $0.card.id == hers.id })
    #expect(kept.words == words)
    #expect(try await again.door.readStudents(sci8, order: .lastName).first { $0.id == one.id }?.flagged == true)
    let sweep = try await again.door.rules.readSweep(sci8)
    #expect(sweep.tiles.first { $0.id == one.id }?.isDone == true)
    #expect(sweep.tiles.first { $0.id == two.id }?.isSkipped == true)
    first.account.signOutHere()
  }

  @Test func aDeleteWaitingForUndoStandsWhenTheAppIsLeft() async throws {
    let first = try await demo()
    let cards = try await notes(first).prefix(2).map(\.card)
    let undo = ObservationUndo()
    #expect(await undo.delete(cards[0], first))
    // Another deleted: the first stands, and Undo brings back only the last.
    #expect(await undo.delete(cards[1], first))
    await undo.undo(first)
    #expect(try await notes(first).contains { $0.card.key == cards[1].key })
    await undo.delete(cards[1], first)
    await undo.end(first)

    let left = try await notes(again(first)).map(\.card.key)
    #expect(!left.contains(cards[0].key))
    #expect(!left.contains(cards[1].key))
    first.account.signOutHere()
  }
}
