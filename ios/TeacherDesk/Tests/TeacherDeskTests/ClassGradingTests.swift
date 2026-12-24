import Foundation
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Class Settings' Grading on the Mac: what asks before it moves a grade, and that nothing of the course % is saved
/// until Save (docs/plans/class-settings-parity.md S and U).
@MainActor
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
    model.save()
    try await until { model.talk.asked != nil }
    #expect(try await rules.editPercent(classId).saved == before)
    await model.talk.asked?.yes()
    let after = try await rules.editPercent(classId).saved.categories
    #expect(after.first?.name == "Projects" && after.first?.weight == 1)
    #expect(model.draft == nil)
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
}
