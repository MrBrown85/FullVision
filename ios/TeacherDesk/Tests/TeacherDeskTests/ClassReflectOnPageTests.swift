import AppKit
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.ClassSettingsReflectLabels

/// The Reflect tab and New Class: what each press keeps (docs/plans/class-settings-parity.md, K to M).
@MainActor @Suite(.inTime)
struct ClassReflectOnPageTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  private func opened() async throws -> ReflectModel {
    let desk = try await PageInWindow.demoDesk(mac)
    let id = try #require(desk.classId)
    try await desk.door.askForReflections(id)
    let model = ReflectModel(desk, id, SettingsTalk())
    try await until {
      try await model.read()
      return model.now != nil
    }
    return model
  }

  private func card(_ model: ReflectModel, _ key: String) async throws -> Rules.ReflectLine {
    try await model.read()
    return try #require(model.now?.cards.first { $0.key == key })
  }

  @Test("L5 L7 L9 L12 L13 L15: turned on, a report's reflection keeps its check-in, questions, date and family words")
  func aReportsReflection() async throws {
    let model = try await opened()
    let first = try #require(model.now?.cards.first { !$0.isOn && !$0.isOwn && $0.canTurn && $0.hasCheckIn })
    await model.turn(first, on: true)
    var now = try await card(model, first.key)
    #expect(now.isOn && now.closes.isEmpty && now.isCheckInOn)
    // The check-in has a switch of its own, which the reflection's leaves as it was.
    model.setCheckIn(now, false)
    try await until { try await card(model, first.key).isCheckInOn == false }
    await model.turn(try await card(model, first.key), on: false)
    await model.turn(try await card(model, first.key), on: true)
    now = try await card(model, first.key)
    #expect(now.isOn && !now.isCheckInOn)

    #expect(await model.close(now, on: "2020-01-01") == Labels.dayPassed)
    #expect(try await card(model, first.key).closes.isEmpty)
    #expect(await model.close(now, on: "2099-06-30").isEmpty)
    try await until { try await card(model, first.key).closes == "2099-06-30" }
    #expect(await model.close(now, on: "").isEmpty)
    try await until { try await card(model, first.key).closes.isEmpty }

    let question = try #require(now.ready.first)
    model.save(now) { try await $0.setQuestionWords($1, id: now.id, questionId: question.id, words: "What helped?") }
    try await until { try await card(model, first.key).ready.first?.words == "What helped?" }
    let words = try await card(model, first.key).ready.map(\.words)
    model.takeOut(try #require(try await card(model, first.key).ready.first), of: now)
    try await until { try await card(model, first.key).ready.map(\.words) == Array(words.dropFirst()) }
    await model.talk.told?.undo?()
    try await until { try await card(model, first.key).ready.map(\.words) == words }
    model.save(now) { try await $0.setFamilyWords($1, id: now.id, words: "Ask about the lab.") }
    try await until { try await card(model, first.key).familyWords == "Ask about the lab." }
  }

  @Test("L18: a copy of a teacher's own goes to the class picked, turned off")
  func copiesToAnother() async throws {
    let model = try await opened()
    let (desk, id) = (model.desk, model.classId)
    let other = try #require(try await desk.door.duplicateClass(id, block: "").classId)
    let builder = BuilderModel(desk, id, SettingsTalk(), try await desk.door.rules.openBuilder(id, id: "")) {}
    builder.draft.title = "How It Went"
    builder.draft.cards[0].words = "Pick one"
    builder.draft.cards[0].choices = ["Yes", "No"]
    await builder.save(on: true)
    var own: Rules.ReflectLine?
    try await until {
      try await model.read()
      own = model.now?.cards.first { $0.title == "How It Went" }
      return own?.isOn == true && model.now?.others.contains { $0.id == other } == true
    }
    let to = try #require(model.now?.others.first { $0.id == other })
    model.copy(try #require(own), to: to)
    try await until { model.said[own?.key ?? ""]?.contains(to.name) == true }
    try await desk.door.askForReflections(other)
    try await until {
      try await desk.door.rules.readReflectTab(other, grade: nil)?.cards.contains {
        $0.title == "How It Went" && !$0.isOn
      } == true
    }
  }

  @Test("M20: a save that fails keeps the draft, and says so")
  func aFailedSaveKeepsTheDraft() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let (rules, id) = (desk.door.rules, try #require(desk.classId))
    var isClosed = false
    let model = BuilderModel(desk, id, SettingsTalk(), try await rules.openBuilder(id, id: "")) { isClosed = true }
    model.draft.title = "How It Went"
    model.draft.cards[0].words = "Pick one"
    model.draft.cards[0].choices = ["Yes", "No"]
    _ = try await desk.door.engine.call(
      "globalThis.FullVisionRules = { ...FullVisionRules, saveReflection: async () => false }")
    await model.save(on: true)
    #expect(!isClosed && model.hasFailed && model.draft.title == "How It Went")
    try await model.read()
    #expect(try await rules.halfBuilt(id)?.title == "How It Went")
  }

  @Test(
    "K5 K19 K20 K24 R6: a combined class leaves out what was unticked, with the slider's number and its levels' order")
  func makesACombinedClass() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    try await desk.door.loadCurriculum()
    let model = NewClassModel(desk, SettingsTalk())
    try await model.read()
    model.change { try await $0.pickGrade($1, grade: "8") }
    await model.settled()
    try await model.read()
    let pairing = try #require(model.now?.pairings.first)
    model.change { try await $0.pressPairing($1, name: pairing.name) }
    await model.settled()
    try await model.read()
    #expect(model.now?.courses.count == 2 && model.now?.pairings.first?.isOn == true)
    let lines = (model.now?.groups ?? []).flatMap(\.lines)
    #expect(lines.count > 1 && lines.allSatisfy(\.isOn) && model.draft?.method == .average && model.draft?.newer == 65)
    let out = lines[0]
    model.change { try await $0.setSkipped($1, keys: [out.key], isSkipped: true) }
    await model.settled()
    var draft = try #require(model.draft)
    (draft.method, draft.newer, draft.step) = (.decayingAvg, 80, 2)
    model.set(draft)
    await model.create()
    let made = try #require(desk.classId)
    let map = try await desk.door.rules.readMapNow(made).map
    #expect(map.competencies.count == lines.count - 1 && map.subjects.count == 2)
    let tab = try await desk.door.rules.readGrading(made, draft: nil, lost: nil, preset: nil).tab
    #expect(tab.method == .decayingAvg && tab.newer == 80 && tab.levels == .asc)
  }

  @Test("K10: a grade typed for the teacher's own class is kept when Return comes right behind it")
  func theGradeOutlastsReturn() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let page = PageInWindow(desk, at: .classSettings(try #require(desk.classId), tab: ClassSettingsList.new))
    defer { page.close() }
    let door = desk.door
    try await until { page.spoken.canPress(Rules.ClassSettingsLabels.makeYourOwn) }
    try page.spoken.press(Rules.ClassSettingsLabels.makeYourOwn)
    let box = Rules.ClassSettingsLabels.gradeExample
    for typed in ["9", "12"] {
      try await page.type(typed, into: box)
      try page.spoken.key("\r", 36)
      try await until { try await door.rules.openNewClass().typedGrade == typed }
      #expect(page.field(box)?.stringValue == typed)
    }
  }
}
