import Foundation
import Testing

@testable import TeacherApp
@testable import TeacherKit

/// Observe's saves (TeacherApp/Observe), in Demo Mode through the engine: each is still there after the app is opened
/// again, and a delete still waiting for its Undo is carried out when the app is left.
@MainActor
struct ObserveTests {
  private let store = Store(
    url: FileManager.default.temporaryDirectory.appending(path: "\(UUID().uuidString)/store.sqlite"))!

  private func open() async throws -> Engine {
    let engine = Engine(store: store, host: nil)
    try await engine.start()
    _ = try await engine.call("FullVisionTeacher.open()")
    return engine
  }

  private func demo() async throws -> Engine {
    let engine = Engine(store: store, host: nil)
    try await engine.start()
    _ = try await engine.call("FullVisionTeacher.startDemo()")
    return engine
  }

  @Test func savesAreKeptThroughARestart() async throws {
    let first = try await demo()
    let students = try #require(await first.students("sci8"))
    let (one, two) = (students[0], students[1])
    let typed = ObsDraft(students: [one.id], text: "Led the lab !concern @\(two.first)", context: "small-group")
    let read = await first.shorthand(typed, in: "sci8")
    #expect(read.students == [one.id, two.id])
    #expect(read.sentiment == "concern")
    #expect(read.text == "Led the lab")
    let saved = await first.add(read, in: "sci8")
    #expect(saved.complete)
    let ids = saved.ids
    #expect(ids.count == 2)
    let made = try #require(await first.feed("sci8", filter: "all", limit: 500)?.cards.first { $0.id == ids[0] })
    let changes = ObsChanges(text: "Led the whole lab", sentiment: "strength", context: nil, dims: ["curiosity"])
    await first.update(made, changes, in: "sci8")
    await first.flag(one.id, in: "sci8")
    await first.flag(one.id, in: "sci8")
    await first.setSkipped(two.id, true, in: "sci8")

    let again = try await open()
    let card = try #require(await again.feed("sci8", filter: "all", limit: 500)?.cards.first { $0.id == ids[0] })
    #expect(card.text == "Led the whole lab")
    #expect(card.sentiment == "strength")
    #expect(card.contextKey == nil)
    #expect(card.tags.map(\.key) == ["curiosity"])
    #expect(await again.students("sci8")?.first { $0.id == one.id }?.flagged == true)
    let sweep = try #require(await again.sweep("sci8"))
    #expect(sweep.tiles.first { $0.id == one.id }?.done == true)
    #expect(sweep.tiles.first { $0.id == two.id }?.skipped == true)
  }

  @Test func aSaveThatStopsPartwayIsNotCalledDoneAndNeverMakesTheStarterTwice() async throws {
    let engine = try await demo()
    let students = try #require(await engine.students("sci8"))
    // The second save fails, as a full phone or a broken record would make it.
    _ = try await engine.call(
      """
      (() => { const real = addQuickOb; globalThis.realAddQuickOb = real; let n = 0;
        globalThis.addQuickOb = (...a) => { if (n++) throw new Error('x'); return real(...a); }; })()
      """)
    var draft = ObsDraft(students: [students[0].id, students[1].id], text: "Led the lab", saveStarter: true)
    let saved = await engine.add(draft, in: "sci8")
    #expect(!saved.complete)
    #expect(saved.saved.map(\.sid) == [students[0].id])
    #expect(saved.problem == "Failed to save \u{2014} try again")
    let starter = try #require(saved.starter)

    // Asking again for the student left, as the sheet does, makes no second starter.
    _ = try await engine.call("globalThis.addQuickOb = globalThis.realAddQuickOb")
    (draft.students, draft.starter, draft.saveStarter) = ([students[1].id], starter, false)
    let again = await engine.add(draft, in: "sci8")
    #expect(again.complete)
    let own = try #require(await engine.starters())
    #expect(!own.suggested)
    #expect(own.items.filter { $0.text == "Led the lab" }.count == 1)
  }

  @Test func aDeleteWaitingForUndoIsCarriedOutWhenTheAppIsLeft() async throws {
    let first = try await demo()
    let cards = try #require(await first.feed("sci8", filter: "all", limit: 2)?.cards)
    let held = HeldDeletes()
    for card in cards {
      held.hold(card.id, for: .seconds(600)) { await first.delete(card.id, of: card.sid, in: "sci8") }
    }
    held.undo(cards[1].id)
    await held.flush()
    #expect(held.ids.isEmpty)

    let again = try await open()
    let left = try #require(await again.feed("sci8", filter: "all", limit: 500)?.cards.map(\.id))
    #expect(!left.contains(cards[0].id))
    #expect(left.contains(cards[1].id))
  }
}
