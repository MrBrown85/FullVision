import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.ClassSettingsLabels

/// The Grading and Competencies tabs, pressed (docs/plans/class-settings-parity.md, R to W, Z and AA).
@MainActor
struct ClassGradingOnPageTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  private func tab(_ page: PageInWindow) async throws -> Rules.GradingTab {
    try await page.desk.door.rules.readGrading(try page.classId, draft: nil, lost: nil, preset: nil).tab
  }

  @Test("R2 R5 W3 W5: a grading system and the order of levels change at once, and the check shows the class's own")
  func styleAndOrder() async throws {
    let page = try await PageInWindow.settings(mac, "grading")
    defer { page.close() }
    let marks = "JSON.stringify(getScores('\(try page.classId.rawValue)'))"
    let scores = try await page.desk.door.engine.value(String.self, marks)
    try await page.shows(Labels.noPercent)
    let orders = page.spoken.window.contentView?.all(NSSegmentedControl.self) ?? []
    let order = try #require(orders.first { $0.label(forSegment: 1)?.hasSuffix("First") == true })
    let was = try await tab(page).levels
    try page.pick(try #require(order.label(forSegment: order.selectedSegment == 0 ? 1 : 0)))
    try await until { try await tab(page).levels != was }
    let letter = try #require(page.spoken.words.first { $0.hasPrefix("Letter") })
    try page.spoken.press(letter)
    try await until { try await tab(page).style == .letter }
    try await page.shows(Labels.notInPercent)
    #expect(!page.has(Labels.noPercent))
    #expect(try await page.desk.door.engine.value(String.self, marks) == scores)
  }

  @Test("Z4 Z5: a wording typed is kept as edited, and Restore puts the Ministry's words back")
  func wordingComesBack() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let model = CompetenciesModel(desk, try #require(desk.classId), SettingsTalk())
    try await model.read()
    let one = try #require(model.now?.map.competencies.first { !$0.isEdited && !$0.words.isEmpty })
    model.boxes.binding(to: .words(one.id), saved: one.words).wrappedValue = "Asks good questions"
    await model.boxes.finish()
    #expect(model.competency(one.id)?.words == "Asks good questions" && model.competency(one.id)?.isEdited == true)
    await model.does(CompetenciesModel.act(.restore, [one.id]))
    await model.talk.asked?.yes()
    try await model.read()
    #expect(model.competency(one.id)?.words == one.words && model.competency(one.id)?.isEdited == false)
  }

  @Test("AA1: Add Competency adds one, open, with its title ready to type over")
  func addsACompetency() async throws {
    let page = try await PageInWindow.settings(mac, "competencies")
    defer { page.close() }
    let (door, id) = (page.desk.door, try page.classId)
    let before = try await door.rules.readMapNow(id).map.competencies
    try await TypingTurn.take(page.spoken.window)
    try await until { page.spoken.canPress(Labels.addCompetency) }
    try page.spoken.press(Labels.addCompetency)
    try await until { try await door.rules.readMapNow(id).map.competencies.count == before.count + 1 }
    let ids = Set(before.map(\.id))
    let new = try #require(try await door.rules.readMapNow(id).map.competencies.first { !ids.contains($0.id) })
    try await until { page.isTyping(in: Labels.title) }
    try await page.type("Weathering", into: Labels.title)
    // The row over the card follows each letter, before it is saved.
    try await until { page.spoken.words.contains("Weathering") }
    #expect(try await door.rules.readMapNow(id).map.competencies.first { $0.id == new.id }?.name == new.name)
    try page.spoken.key("\r", 36)
    try await until {
      try await door.rules.readMapNow(id).map.competencies.first { $0.id == new.id }?.name == "Weathering"
    }
  }

  @Test("U18 U20: a category with no work goes without a question, and nothing is saved until Save")
  func dropsAnEmptyCategory() async throws {
    let page = try await PageInWindow.settings(mac, "grading")
    defer { page.close() }
    let (rules, id) = (page.desk.door.rules, try page.classId)
    let before = try await rules.editPercent(id).saved.categories
    try await until { page.spoken.canPress(Labels.edit) }
    try page.spoken.press(Labels.edit)
    try await until { page.spoken.canPress(Labels.addCategory) }
    try page.spoken.press(Labels.addCategory)
    let gone = "\(Labels.deleteCategory): \(Labels.unnamed)"
    try await until { page.spoken.canPress(gone) }
    try page.spoken.press(gone)
    try await until { !page.spoken.canPress(gone) }
    #expect(page.spoken.front === page.spoken.window)
    #expect(try await rules.editPercent(id).saved.categories == before)
  }
}
