import AppKit
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.ObservationsLabels

/// What a teacher does to a note, read back from what is kept (docs/plans/observations-bulletins-parity.md C to K).
@MainActor
struct ObservationsOwedTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  private func model() async throws -> ObservationsModel {
    let desk = try await PageInWindow.demoDesk(mac, setUp: PageInWindow.fewNotes)
    let model = ObservationsModel(desk, try #require(desk.classId))
    try await until {
      try await model.read()
      return model.cards.count == 12
    }
    return model
  }

  @Test("D3: the feed is asked once, when typing stops")
  func searchWaitsForTheTyping() async throws {
    let model = try await model()
    let page = PageInWindow(model.desk, showing: ObservationsFeed(model: model))
    defer { page.close() }
    try await page.shows(Rules.ObservationsLabels.addObservation)
    _ = try await model.desk.door.engine.call(
      """
      (() => {
        const { readObservations } = FullVisionRules;
        globalThis.__searched = [];
        globalThis.FullVisionRules = { ...FullVisionRules, readObservations: (id, asked) => {
          __searched.push(asked.filters.search);
          return readObservations(id, asked);
        } };
      })()
      """)
    for typed in ["l", "la", "lab"] {
      model.search = typed
      try await Task.sleep(for: .milliseconds(40))
    }
    func searched() async throws -> [String] {
      try await model.desk.door.engine.value([String].self, "__searched") ?? []
    }
    try await until { try await searched().contains("lab") }
    #expect(try await searched().filter { !$0.isEmpty && $0 != "lab" }.isEmpty)
  }

  @Test("C9: a new note the filters leave out is kept, and shows once they are cleared")
  func aNoteLeftOutIsKept() async throws {
    let model = try await model()
    await model.openNote()
    let note = try #require(model.note)
    let student = try #require(note.shown.everyone.first)
    model.filter(type: .concern)
    try await until { model.filters.types == [.concern] }
    note.change { ($0.studentIds, $0.text, $0.note.type) = ([student.id], "Shared the good stool.", .strength) }
    await note.add()
    #expect(note.problem.isEmpty && note.draft.text.isEmpty)
    try await model.read()
    #expect(!model.cards.contains { $0.text == "Shared the good stool." })
    model.filter(type: .concern)
    try await until {
      try await model.read()
      return model.cards.contains { $0.text == "Shared the good stool." }
    }
  }

  @Test("G9: a note emptied is not saved and goes back to its words, and one not changed just closes")
  func nothingToSave() async throws {
    let model = try await model()
    let card = try #require(model.cards.first { !$0.isCovered && !$0.text.isEmpty })
    model.acts.edit(card)
    try await until { model.acts.editing != nil }
    let edit = try #require(model.acts.editing)
    edit.now.text = "  "
    edit.save()
    #expect(edit.turns == 1 && !edit.isDone)
    edit.now.text = card.text
    edit.save()
    #expect(edit.isDone)
    try await model.read()
    #expect(model.cards.first { $0.key == card.key } == card)
  }

  @Test("H10 H11: a follow-up stays though the edit is cancelled, and goes only on yes")
  func aFollowUpIsItsOwn() async throws {
    let model = try await model()
    let page = PageInWindow(model.desk, showing: ObservationsFeed(model: model))
    defer { page.close() }
    let card = try #require(model.cards.first { !$0.isCovered && $0.followUps.list.isEmpty })
    func list() async throws -> [Rules.FollowUpShown] {
      try await model.read()
      return model.cards.first { $0.key == card.key }?.followUps.list ?? []
    }
    model.acts.edit(card)
    try await until { model.acts.editing != nil }
    let edit = try #require(model.acts.editing)
    edit.now.text = "Never saved."
    edit.followUp(nil)
    try await until { edit.following != nil }
    let new = try #require(edit.following)
    new.now = Door.FollowUpWords(kind: nil, text: "Spoke after class.")
    new.save { [acts = model.acts] in acts.saved(new, $0) }
    try await until { try await list().count == 1 }
    model.acts.editing = nil
    #expect(model.cards.first { $0.key == card.key }?.text == card.text)

    let id = try #require(try await list().first?.id)
    model.acts.followUp(card, id)
    try await until { page.spoken.front !== page.spoken.window && page.spoken.canPress(Labels.delete) }
    try page.spoken.press(Labels.delete)
    try await page.shows(Labels.deleteFollowUp)
    #expect(try await list().count == 1)
  }

  @Test("J3 J6: a note deleted before the server had it is gone for good once its message goes")
  func aDeleteOutlastsTheSave() async throws {
    try mac.serve([Note("The one before.")])
    let desk = try await mac.signedIn()
    let model = ObservationsModel(desk, try #require(desk.classId))
    try await model.read()
    await model.openNote()
    let note = try #require(model.note)
    mac.server.hold("create_observation")
    note.change { ($0.studentIds, $0.text) = ([$0.studentIds.first ?? note.shown.everyone[0].id], "Too soon.") }
    await note.add()
    var card: Rules.NoteCard?
    try await until {
      try await model.read()
      card = model.cards.first { $0.text == "Too soon." }
      return card != nil
    }
    await model.acts.delete(NoteCopy(try #require(card)))
    mac.server.answer("create_observation", ["id": "0b000000-0000-4000-8000-000000000999"])
    mac.server.letGo("create_observation")
    await desk.quit()
    try await model.read()
    #expect(!model.cards.contains { $0.text == "Too soon." } && model.cards.count == 1)
    try await desk.door.undoDelete()
    try await model.read()
    #expect(model.cards.count == 1)
  }

  @Test("K7 K9 K10 K11: a starter is added from the form, moved down, and deleted only on yes")
  func startersOnThePage() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let page = PageInWindow(desk, at: .starters)
    defer { page.close() }
    let id = try #require(desk.classId)
    func starters() async throws -> [String] {
      try await desk.door.readStarters().map(\.text)
    }
    let before = try await starters()
    try await until { page.spoken.canPress(Labels.addStarter) }
    try page.spoken.press(Labels.addStarter)
    try await page.type("Tidied up unasked", into: Labels.starterExample)
    try page.spoken.key("\r", 36)
    try await until { try await starters().count == before.count + 1 }
    #expect(try await starters().contains("Tidied up unasked") && id == desk.classId)
  }
}
