import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Class Settings' Grading on the Mac: what asks before it moves a grade, and that nothing of the course % is saved
/// until Save (docs/plans/class-settings-parity.md S and U).
@MainActor @Suite(.inTime)
struct ClassGradingTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  private func opened() async throws -> GradingModel {
    let desk = try await PageInWindow.demoDesk(mac)
    let model = GradingModel(desk, try #require(desk.classId), SettingsTalk())
    try await model.read()
    return model
  }

  @Test("S10 S11 S12: a method that would change a grade is saved only on yes")
  func aMethodAsks() async throws {
    let model = try await opened()
    #expect(model.now?.tab.method == .average)
    let highest = Door.SetupChange(method: .highest, newer: nil, recent: nil, areCoursesEqual: nil)
    await model.choose(highest)
    let asked = try #require(model.talk.asked)
    #expect(asked.asks.yes == Rules.ClassSettingsLabels.changeMethod)
    #expect(asked.asks.words.last == Rules.ClassSettingsLabels.copiedMarks)
    try await model.read()
    #expect(model.now?.tab.method == .average)
    await asked.yes()
    try await model.read()
    #expect(model.now?.tab.method == .highest)
    // The same one again changes nobody, so it asks nothing.
    model.talk.asked = nil
    await model.choose(highest)
    #expect(model.talk.asked == nil)
  }

  @Test("S13: All Scores is sent as none, not left out")
  func everyScoreCounts() async throws {
    let model = try await opened()
    for limit in [3.0, nil] {
      model.talk.asked = nil
      await model.choose(Door.SetupChange(method: nil, newer: nil, recent: .some(limit), areCoursesEqual: nil))
      await model.talk.asked?.yes()
      try await model.read()
      #expect(model.now?.tab.recent == limit)
    }
  }

  @Test("U3 U5 U8 U9: categories are saved only by Save, once their weights total 100")
  func categoriesWaitForSave() async throws {
    let model = try await opened()
    let (rules, classId) = (model.desk.door.rules, model.classId)
    let before = try await rules.editPercent(classId).saved
    model.edit()
    try await until { model.draft != nil }
    let first = try #require(model.draft?.categories.first)
    model.name(of: first.id).wrappedValue = "Projects"
    model.set(first.id) { $0.weight = first.weight - 10 }
    try await model.read()
    #expect(model.now?.isChanged == true && model.now?.canSave == false)
    model.save()
    model.change { try await $0.splitWeights($1, at: 0, weight: 0) }
    await model.settled()
    #expect(try await rules.editPercent(classId).saved == before)
    model.cancel()
    try await model.read()
    #expect(model.now?.categories.map(\.category) == before.categories)

    model.edit()
    try await until { model.draft != nil }
    model.name(of: first.id).wrappedValue = "Projects"
    model.change { try await $0.splitWeights($1, at: 0, weight: 1) }
    await model.settled()
    try await model.read()
    #expect(model.now?.canSave == true)
    // A Proficiency class shows no %, so no grade moves and nothing is asked.
    model.save()
    try await until { model.draft == nil }
    #expect(model.talk.asked == nil)
    let after = try await rules.editPercent(classId).saved.categories
    #expect(after.first?.name == "Projects" && after.first?.weight == 1)
  }

  @Test("U28: a % that would move a grade asks before it is saved")
  func aPercentAsks() async throws {
    let model = try await opened()
    let (rules, classId) = (model.desk.door.rules, model.classId)
    try await model.desk.door.saveGradingStyle(classId, style: .letter)
    try await model.read()
    let before = try await rules.editPercent(classId).saved
    model.edit()
    try await until { model.draft != nil }
    model.type("3", "90")
    model.type("4", "100")
    await model.settled()
    try await model.read()
    model.save()
    try await until { model.talk.asked != nil }
    #expect(try await rules.editPercent(classId).saved == before && model.draft != nil)
    await model.talk.asked?.yes()
    #expect(try await rules.editPercent(classId).saved != before && model.draft == nil)
  }

  @Test("U6: leaving with changes stays and asks, and Discard goes on")
  func leavingAsks() async throws {
    let model = try await opened()
    let (desk, here) = (model.desk, Place.classSettings(model.classId, tab: "grading"))
    desk.place = here
    desk.mayLeave = { model.hold(from: $0) }
    model.edit()
    try await until { model.draft != nil }
    desk.place = .page(.dashboard)
    #expect(desk.place == .page(.dashboard) && model.talk.asked == nil)
    desk.place = here
    model.type("3", "80")
    await model.settled()
    try await model.read()
    desk.place = .page(.dashboard)
    #expect(desk.place == here)
    let asked = try #require(model.talk.asked)
    #expect(asked.isDanger && asked.no == Rules.ClassSettingsLabels.keepEditing)
    await asked.yes()
    #expect(desk.place == .page(.dashboard) && model.draft == nil)
  }

  @Test(
    "Quitting with changes asks in the page's own words: Keep Editing stays with them all, and Discard lets it quit")
  func quittingAsks() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let classId = try #require(desk.classId)
    let page = PageInWindow(desk, at: .classSettings(classId, tab: "grading"))
    defer { page.close() }
    try await until { desk.holding != nil }
    let model = try #require(desk.holding as? GradingModel)
    try await until { model.now != nil }
    #expect(!desk.asksToQuit)
    model.edit()
    try await until { model.draft != nil }
    model.type("3", "80")
    await model.settled()
    try await until { desk.asksToQuit }
    let draft = model.draft

    let stays = Task { await desk.mayQuit() }
    try await until { model.talk.asked != nil }
    let labels = Rules.ClassSettingsLabels.self
    #expect(model.talk.asked?.asks.title == labels.discardTitle && model.talk.asked?.no == labels.keepEditing)
    model.talk.asked?.said?()
    model.talk.asked = nil
    #expect(await stays.value == false && model.draft == draft && desk.asksToQuit)

    let goes = Task { await desk.mayQuit() }
    try await until { model.talk.asked != nil }
    await model.talk.asked?.yes()
    #expect(await goes.value && !desk.asksToQuit)
  }
}
