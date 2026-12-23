import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The App Icon Count on the Mac: lines I1 to I3 and I5 of docs/plans/settings-parity.md. The rule it counts by is the
/// web's (tests/app-badge.test.js).
@MainActor
struct IconCountProofTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  /// The number on the Dock icon, and whether macOS allows one.
  @MainActor private final class Dock {
    var number = 0
    var isAllowed = true
    var icon: DockIcon { DockIcon(show: { self.number = $0 }, allow: { self.isAllowed }) }
  }

  // I1 I2: turned on in the account menu, it is To Grade, and one fewer once a piece is graded. I5: turned off, none.
  @Test func theSwitchPutsToGradeOnTheIcon() async throws {
    let dock = Dock()
    let page = try await GradebookOpened.open(mac, .scores)
    let desk = page.desk
    desk.dock = dock.icon
    let window = SpokenWindow(DeskWindow(desk: desk))
    defer { window.close() }
    #expect(try await item(window).state == .off)
    try await window.accountMenu().choose("App Icon Count")
    // The sample has one class, and its Gradebook says the same.
    let sheet = page.shown.sheet
    let waiting = Int(try #require(sheet.shows.first { $0.id == .toGrade }?.count))
    try await until { waiting > 0 && dock.number == waiting }
    #expect(try await item(window).state == .on)

    let column = try #require(
      sheet.pieces.indices.first { at in
        sheet.pieces[at].assessment.scoring == .levels && sheet.rows.contains { $0.marks[at].waiting.toGrade }
      })
    let row = try #require(sheet.rows.first { $0.marks[column].waiting.toGrade })
    let work = sheet.pieces[column].assessment
    let cell = Door.Cell(classId: try #require(desk.classId), studentId: row.student.id, assessmentId: work.id)
    let level = Door.Level(level: 3, plusMinus: 0)
    for criterion in work.rows { _ = try await desk.door.setLevel(cell, rowId: criterion.id, level: level) }
    try await until { dock.number == waiting - 1 }

    try await window.accountMenu().choose("App Icon Count")
    try await until { dock.number == 0 }
    for criterion in work.rows { _ = try await desk.door.setLevel(cell, rowId: criterion.id, level: nil) }
    try await Task.sleep(for: .seconds(2))
    #expect(dock.number == 0)
  }

  // I3: not allowed, it goes back off and says where to allow it.
  @Test func notAllowedItStaysOffAndSaysWhere() async throws {
    let dock = Dock()
    dock.isAllowed = false
    let desk = try await mac.signedIn()
    desk.dock = dock.icon
    let page = SpokenWindow(DeskWindow(desk: desk))
    defer { page.close() }
    try await page.accountMenu().choose("App Icon Count")
    try await until { page.canPress("Open System Settings") }
    #expect(page.words.contains("Notifications Are Off for FullVision"))
    try page.press("Cancel")
    try await until { page.window.attachedSheet == nil }
    #expect(try await item(page).state == .off)
    #expect(dock.number == 0 && !desk.isIconCounted)
  }

  // It is kept on this Mac: on when the app opens again. I5: signing out clears the number, and the switch.
  @Test func itIsKeptUntilSigningOut() async throws {
    let first = try mac.desk()
    await first.open()
    await first.startDemo()
    first.dock = Dock().icon
    await first.turnIconCount(true)
    await first.door.engine.stop()

    let dock = Dock()
    let again = try mac.desk()
    again.dock = dock.icon
    await again.open()
    try await until { dock.number > 0 }
    await again.leave()
    #expect(dock.number == 0 && !again.isIconCounted)
    await again.startDemo()
    try await Task.sleep(for: .seconds(2))
    #expect(again.phase == .open && dock.number == 0 && !again.isIconCounted)
  }

  private func item(_ page: SpokenWindow) async throws -> NSMenuItem {
    try await #require(page.accountMenu().item(withTitle: "App Icon Count"))
  }
}
