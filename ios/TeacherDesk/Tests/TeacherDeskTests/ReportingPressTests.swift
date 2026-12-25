import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.ReportingLabels

/// Write Comments, a press or a key at a time, each read back from what was saved (docs/plans/reporting-parity.md).
@MainActor
struct ReportingPressTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  private static let mine = "She keeps kiwi notes."

  /// A comment of two sentences the teacher wrote.
  private func open() async throws -> WritingInWindow {
    let opened = try await WritingInWindow.open(mac)
    opened.model.beginTyping("")
    opened.model.typed("\(Self.mine) She reads aloud.")
    await opened.model.endTyping(isKept: true)
    try await opened.page.shows(Self.mine)
    return opened
  }

  // F1 F3 K19: a click on a sentence opens it to type in. Escape puts it back, and Return keeps the change.
  @Test func aSentenceIsChangedWhereItStands() async throws {
    let opened = try await open()
    defer { opened.page.close() }
    let before = try await opened.saved()
    try opened.page.spoken.press(Self.mine)
    try await opened.type("Something else.", in: try await opened.box(Self.mine))
    try opened.page.spoken.key("\u{1B}", 53)
    var fields: [String] { opened.page.spoken.window.contentView?.all(NSTextField.self).map(\.stringValue) ?? [] }
    var looks = Looks(200)
    let isClosed = try await looks.see { !fields.contains("Something else.") }
    #expect(
      isClosed,
      "\(fields) \(String(describing: opened.page.spoken.window.firstResponder)) \(opened.model.shown?.words ?? "")")
    #expect(try await opened.saved() == before)
    try opened.page.spoken.press(Self.mine)
    try await opened.type("She keeps careful notes.", in: try await opened.box(Self.mine))
    try opened.page.spoken.key("\r", 36)
    try await until { try await opened.saved() == "She keeps careful notes. She reads aloud." }
  }

  // F8: ✕ takes a sentence out at once, and Undo puts it back where it was.
  @Test func aSentenceIsTakenOutAndBack() async throws {
    let opened = try await open()
    defer { opened.page.close() }
    let before = try await opened.saved()
    try opened.page.spoken.press(Labels.takeOut)
    try await until { try await opened.saved() == "She reads aloud." }
    opened.model.takeBack()
    try await until { try await opened.saved() == before }
  }

  // K22: typing saves by itself after a pause, with the box still open.
  @Test func typingSavesAfterAPause() async throws {
    let opened = try await open()
    defer { opened.page.close() }
    opened.model.beginTyping(opened.model.shown?.words ?? "")
    opened.model.typed("Only this now.")
    #expect(try await opened.saved() != "Only this now.")
    try await until { try await opened.saved() == "Only this now." }
    #expect(opened.model.visit.typing != nil)
    await opened.model.endTyping(isKept: true)
  }

  // H18 H20: a total that isn't one saves neither box, and a whole number saves both.
  @Test func attendanceIsSavedOnlyWhenBothAreNumbers() async throws {
    let opened = try await WritingInWindow.open(mac)
    defer { opened.page.close() }
    let boxes = try #require(opened.page.spoken.window.contentView?.all(NSTextField.self)).filter {
      $0.isEditable && $0.frame.width < 60
    }
    try #require(boxes.count == 2)
    func totals() async throws -> [Double?] {
      let row = opened.model.shown?.boxes.first { $0.key == .attendance }?.facts.compactMap(\.attendance).first
      return [row?.absences, row?.lates]
    }
    try await opened.type("3", in: boxes[0])
    try await until {
      try await opened.read()
      return try await totals() == [3, nil]
    }
    try await opened.type("500", in: boxes[1])
    try await opened.page.shows(Labels.attendanceWrong)
    try await opened.read()
    #expect(try await totals() == [3, nil])
    try await opened.type("2", in: boxes[1])
    try await until {
      try await opened.read()
      return try await totals() == [3, 2]
    }
  }

  // J14: the closing sentence is typed for the class. Cancel saves nothing, and Return saves it.
  @Test func theClosingSentenceIsTypedForTheClass() async throws {
    let opened = try await WritingInWindow.open(mac)
    defer { opened.page.close() }
    func closing() -> Rules.FactDrawn? {
      opened.model.shown?.boxes.flatMap(\.facts).first { $0.classLine?.kind == .closing }
    }
    let change = try #require(closing()?.classLine?.change)
    let now = try #require(closing()?.quote)
    try opened.page.spoken.press(change)
    try await opened.type("Kiwi for now.", in: try await opened.box(now))
    try opened.page.spoken.press(Shared.cancel)
    try await opened.read()
    #expect(closing()?.quote == now)
    try opened.page.spoken.press(change)
    try await opened.type("Kiwi for good.", in: try await opened.box(now))
    try opened.page.spoken.key("\r", 36)
    try await until {
      try await opened.read()
      return closing()?.quote == "Kiwi for good."
    }
  }

  // M1 N14: ⌘ Return approves from anywhere on the page, and opens the next student.
  @Test func commandReturnApprovesAndGoesOn() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let page = PageInWindow(desk, at: .page(.reporting))
    defer { page.close() }
    try await page.shows(Labels.teacherComment)
    try await until { desk.commentOn != nil }
    let first = try #require(desk.commentOn)
    try page.spoken.key("\r", 36, .command)
    try await until { desk.commentOn != first }
    let report = try await desk.door.readReportShown(WritingInWindow.sci8)
    let all = try await desk.door.readComments(WritingInWindow.sci8, report: report)
    #expect(all.filter { $0.isApproved == true }.map(\.studentId) == [first])
  }
}
