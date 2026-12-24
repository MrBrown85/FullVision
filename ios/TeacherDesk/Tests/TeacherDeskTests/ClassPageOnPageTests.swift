import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.ClassSettingsPageLabels

/// The Student Page tab, pressed: each switch is read back from what the class keeps
/// (docs/plans/class-settings-parity.md, H to J).
@MainActor
struct ClassPageOnPageTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  private func switches(_ page: PageInWindow) async throws -> Door.PageSwitches {
    try await page.desk.door.rules.readStudentPageTab(
      try page.classId, cards: nil, filter: .all, opened: nil, named: []
    ).switches
  }

  @Test("H1 H4 H5: a new class starts with its page off and on When I Return Them, and shows only the switch")
  func startsOff() async throws {
    let page = try await PageInWindow.settings(mac, "student-page")
    defer { page.close() }
    let door = page.desk.door
    let copy = try #require(try await door.duplicateClass(try page.classId, block: "").classId)
    page.desk.place = .classSettings(copy, tab: "student-page")
    try await page.shows(Labels.isOffSays)
    #expect(!page.has(Labels.returnGrades) && !page.has(Labels.studentCards))
    #expect(try await switches(page).isOn == false)
  }

  @Test("H4 H13 H15 H16: each switch and choice is kept, one at a time")
  func eachIsKept() async throws {
    let page = try await PageInWindow.settings(mac, "student-page")
    defer { page.close() }
    try await page.shows(Labels.returnGrades)
    var was = try await switches(page)
    for (name, part) in [
      (Labels.sendWork, \Door.Extras.sendWork), (Labels.reflectOnFeedback, \.reflect), (Labels.showOverall, \.overall),
    ] {
      let before = try #require(was.extras)
      try await until { page.spoken.canPress(name) }
      try page.spoken.press(name)
      try await until { try await switches(page).extras?[keyPath: part] == !before[keyPath: part] }
      let now = try #require(try await switches(page).extras)
      #expect(
        [now.sendWork != before.sendWork, now.reflect != before.reflect, now.overall != before.overall].count { $0 }
          == 1)
      was = try await switches(page)
    }
    let isHeld = was.returns == .onReturn
    try page.pick(isHeld ? Labels.whenSaved : Labels.whenReturned)
    try await until {
      // It asks first when drafts are waiting.
      if page.spoken.canPress(Labels.returnAndChange) { try page.spoken.press(Labels.returnAndChange) }
      return try await switches(page).returns == (isHeld ? .onSave : .onReturn)
    }
  }

  @Test("H9: when the drafts can't be counted it says so, and the page stays on")
  func couldNotCount() async throws {
    let page = try await PageInWindow.settings(mac, "student-page")
    defer { page.close() }
    try await page.shows(Labels.returnGrades)
    #expect(try await switches(page).returns == .onReturn)
    _ = try await page.desk.door.engine.call(
      "globalThis.FullVisionDoor = { ...FullVisionDoor, countDrafts: async () => null }")
    try page.pick(Labels.whenSaved)
    try await page.shows(Labels.couldNotCount)
    #expect(try await switches(page).returns == .onReturn && page.spoken.front === page.spoken.window)
  }

  @Test("H33: the preview closes when the page is turned off, as on another device")
  func thePreviewCloses() async throws {
    let page = try await PageInWindow.settings(mac, "student-page")
    defer { page.close() }
    try await until { page.spoken.canPress(Labels.openPreview) }
    try page.spoken.press(Labels.openPreview)
    try await until { page.spoken.front !== page.spoken.window }
    #expect(try await page.desk.door.changePage(try page.classId, change: Door.PageChange(isOn: false, returns: nil)))
    try await until { page.spoken.front === page.spoken.window }
  }

  @Test("J7 J16: another filter clears the ticks, and Paused is kept for the one student")
  func ticksAndPause() async throws {
    let page = try await PageInWindow.settings(mac, "student-page")
    defer { page.close() }
    let door = page.desk.door
    try await door.askForOptions(try page.classId)
    func students() async throws -> [Door.PageStudent] {
      try await door.rules.readStudentPageTab(try page.classId, cards: nil, filter: .all, opened: nil, named: [])
        .students
    }
    let one = try #require(try await students().first)
    try await until { page.spoken.canPress("Select \(one.name)") }
    try page.spoken.press("Select \(one.name)")
    try await page.shows("1 Selected")
    try page.spoken.press("Pause Student Page")
    try await until { try await students().filter(\.isPaused).map(\.id) == [one.id] }
    let all = page.spoken.words.first { $0.hasPrefix("Not Printed ") || $0.hasPrefix("Never Opened ") }
    try page.spoken.press(try #require(all))
    try await until { !page.has("1 Selected") }
  }

  @Test("I9 I13: New Codes asks for everyone first, and a last day gone by says no card opens")
  func newCodesAndDays() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let (door, id) = (desk.door, try #require(desk.classId))
    let students = try await door.readStudents(id, order: .lastName)
    let made = try await door.makeCardsNow(id, asks: students.map { Door.CardAsk(studentId: $0.id, replaces: nil) })
    try await door.markPrinted(id, cards: made)
    let page = PageInWindow(desk, at: .classSettings(id, tab: "student-page"))
    defer { page.close() }
    let before = try #require(try await door.readCards(id))
    #expect(!before.isEmpty)
    try await until { page.spoken.canPress(Labels.newCodes) }
    try page.spoken.press(Labels.newCodes)
    try await until { page.spoken.front !== page.spoken.window }
    #expect(page.has("New Codes for All \(students.count) Students?"))
    #expect(try await door.readCards(id) == before)
    try page.spoken.press(Rules.ClassSettingsLabels.cancel)
    try await until { page.spoken.front === page.spoken.window }
    try await door.stopCardsOn(id, day: "2026-01-05")
    try await page.shows(Labels.dayPassed)
  }
}
