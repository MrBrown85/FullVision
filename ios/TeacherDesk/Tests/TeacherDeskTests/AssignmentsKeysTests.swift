import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// What the keyboard does on the Mac's Assignments page: leaving a box, the arrows, and Escape.
@MainActor @Suite(.serialized)
struct AssignmentsKeysTests {
  private let mac: OneMac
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

  // G4: → and ← go through the class list, and the keyboard stays on the same criterion. A comment's box keeps them.
  @Test func arrowsGoToTheNextStudentOnTheSameRow() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let model = AssignmentsModel(desk, try #require(desk.classId))
    let students = try await desk.door.readStudents(model.classId, order: .lastName).map(\.id)
    let poster = Door.AssessmentId(rawValue: "sci8a3")
    model.order = students
    model.change { rules, _ in
      try await rules.pickStudent(try await rules.openWork(poster, show: nil), student: students[0])
    }
    let page = PageInWindow(desk, showing: AssignmentsPage(model: model))
    defer { page.close() }
    let window = page.spoken.window
    try await TypingTurn.take(window)
    try await until { model.student == students[0] && model.grading[poster]?.blocks.first?.studentId == students[0] }
    let rows = try #require(model.grading[poster]?.blocks.first?.rows.map(\.rowId))
    func press(_ code: UInt16, _ letters: String = "") throws {
      NSApplication.shared.sendEvent(
        try #require(
          NSEvent.keyEvent(
            with: .keyDown, location: .zero, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime,
            windowNumber: window.windowNumber, context: nil, characters: letters, charactersIgnoringModifiers: letters,
            isARepeat: false, keyCode: code)))
    }
    let spoken = try #require(model.grading[poster]?.blocks.first?.rows[1].line?.spoken)
    try await until {
      page.focus(spoken)
      return model.keyboard?.at == .row(students[0], rows[1])
    }
    try press(124)
    try await until { model.student == students[1] && model.keyboard?.at == .row(students[1], rows[1]) }
    try press(123)
    try await until { model.student == students[0] && model.keyboard?.at == .row(students[0], rows[1]) }
    try press(123)  // Nobody is before the first.
    try await Task.sleep(for: .milliseconds(200))
    #expect(model.student == students[0])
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

  // Q7: a name nobody has typed is all chosen as its box takes the keyboard, so the first key replaces it.
  @Test(arguments: [true, false]) func aNameNobodyHasTypedIsTypedOver(isUnnamed: Bool) async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    var typed = ""
    let page = PageInWindow(
      desk,
      showing: FormText(label: "Name", saved: "Criterion 1", lines: 1...4, isUnnamed: isUnnamed) { typed = $0 },
      size: NSSize(width: 300, height: 100))
    defer { page.close() }
    let window = page.spoken.window
    func box(in view: NSView?) -> NSTextField? {
      (view as? NSTextField) ?? view?.subviews.lazy.compactMap(box).first
    }
    try await until { box(in: window.contentView) != nil }
    try await TypingTurn.take(window)
    window.makeFirstResponder(box(in: window.contentView))
    // A click leaves the caret where it was pressed.
    (window.firstResponder as? NSTextView)?.setSelectedRange(NSRange(location: 11, length: 0))
    try await Task.sleep(for: .milliseconds(300))
    (window.firstResponder as? NSTextView)?.insertText("T", replacementRange: NSRange(location: NSNotFound, length: 0))
    try await until { !typed.isEmpty }
    #expect(typed == (isUnnamed ? "T" : "Criterion 1T"))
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
