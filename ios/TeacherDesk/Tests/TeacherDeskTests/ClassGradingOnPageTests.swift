import AppKit
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.ClassSettingsLabels

/// The Grading and Competencies tabs, pressed (docs/plans/class-settings-parity.md, R to W, Z and AA).
@MainActor @Suite(.inTime)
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
    var orders: [NSObject] = []
    try await until {
      orders = page.spoken.parts(of: page.spoken.window).filter {
        (SpokenWindow.asked($0, "accessibilityRole") as? String)?.hasSuffix("Button") == true
          && (SpokenWindow.asked($0, "accessibilityLabel") as? String)?.hasSuffix("First") == true
      }
      return orders.count == 2
    }
    let was = try await tab(page).levels
    let other = try #require(orders.first { $0.value(forKey: "accessibilitySelected") as? Bool != true })
    try page.pick(try #require(SpokenWindow.asked(other, "accessibilityLabel") as? String))
    try await until { try await tab(page).levels != was }
    let letter = try #require(page.spoken.words.first { $0.hasPrefix("Letter") })
    try page.spoken.press(letter)
    try await until { try await tab(page).style == .letter }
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

  @Test("AA1 Z1: Add Competency adds one to the class, and its title is saved only as the box is left")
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
    #expect(try await door.rules.readMapNow(id).map.competencies.first { $0.id == new.id }?.name == new.name)
    try page.spoken.key("\r", 36)
    try await until {
      try await door.rules.readMapNow(id).map.competencies.first { $0.id == new.id }?.name == "Weathering"
    }
  }
}
