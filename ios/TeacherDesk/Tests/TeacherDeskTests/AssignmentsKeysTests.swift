import AppKit
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Dates and grades given by hand on the Mac's Assignments page: a date is saved by leaving its box, and none by a drag
/// Escape stops. Grades given by the keyboard are in AssignmentsKeysTests+Card.swift.
@MainActor @Suite(.inTime, .serialized)
struct AssignmentsKeysTests {
  let mac: OneMac
  init() throws { mac = try OneMac() }

  // I27: Until a Day… is saved by leaving its box, and Escape, or leaving it as it opened, saves nothing.
  @Test(arguments: [false, true]) func aDayStillToBeGivenIsSavedByLeavingTheBox(isChosen: Bool) async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    var given: [String?] = []
    let page = PageInWindow(
      desk, showing: GiveDay(name: "Last Day", first: "2026-12-01") { given.append($0) },
      size: NSSize(width: 400, height: 100))
    defer { page.close() }
    let window = page.spoken.window
    func picker(in view: NSView?) -> NSDatePicker? {
      (view as? NSDatePicker) ?? view?.subviews.lazy.compactMap(picker).first
    }
    try await until { picker(in: window.contentView) != nil }
    let box = try #require(picker(in: window.contentView))
    try await TypingTurn.take(window)
    window.makeFirstResponder(box)
    if isChosen {
      box.dateValue = try #require(Day.date("2027-02-05"))
      box.sendAction(box.action, to: box.target)
    }
    try await Task.sleep(for: .milliseconds(200))
    #expect(given.isEmpty)
    window.makeFirstResponder(nil)
    try await until { !given.isEmpty }
    #expect(given == [isChosen ? "2027-02-05" : nil])
  }

  // Y12 AA5: Escape stops a drag that is still going: nothing moves, and the next drag is a new one.
  @Test func escapeStopsADragOfTheCalendar() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let page = AssignmentsModel(desk, try #require(desk.classId))
    try await page.read()
    let model = CalendarModel(page)
    await model.read()
    let lab = Door.AssessmentId(rawValue: "sci8a21")
    let dates = { try await desk.door.rules.readWorkPage(page.classId, asked: .nothing).list.dates(of: lab) }
    let was = try await dates()
    model.drag(.piece(lab, .move, by: 7))
    let escape = try #require(
      NSEvent.keyEvent(
        with: .keyDown, location: .zero, modifierFlags: [], timestamp: 0, windowNumber: 0, context: nil,
        characters: "\u{1B}", charactersIgnoringModifiers: "\u{1B}", isARepeat: false, keyCode: 53))
    NSApplication.shared.sendEvent(escape)
    #expect(model.drag == nil)
    model.drag(.piece(lab, .move, by: 8))  // The pointer still moves.
    model.drop()
    model.drag(.days(from: 20_800, to: 20_803))
    NSApplication.shared.sendEvent(escape)
    model.drop()
    try await Task.sleep(for: .milliseconds(300))
    #expect(try await dates() == was && page.asked == nil && desk.making == nil)
    model.drag(.piece(lab, .move, by: 7))
    model.drop()
    try await until { try await dates() != was || page.asked != nil }
  }
}

extension Rules.WorkList {
  fileprivate func dates(of id: Door.AssessmentId) -> String {
    (folders.flatMap(\.cards) + loose).first { $0.id == id }?.dates ?? ""
  }
}

extension PageInWindow {
  /// Gives the keyboard to what has this name.
  func focus(_ name: String) {
    let give = NSSelectorFromString("setAccessibilityFocused:")
    for part in spoken.parts(of: spoken.front)
    where SpokenWindow.asked(part, "accessibilityLabel") as? String == name && part.responds(to: give) {
      part.setValue(true, forKey: "accessibilityFocused")
    }
  }
}
