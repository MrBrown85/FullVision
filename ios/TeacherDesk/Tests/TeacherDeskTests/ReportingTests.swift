import AppKit
import PDFKit
import SwiftUI
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.ReportingLabels

/// Reporting on the Mac: the comment saved, who may see what, and the grades printed (docs/plans/reporting-parity.md and
/// reporting-print-parity.md).
@MainActor @Suite(.inTime)
struct ReportingTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  private static let sci8 = Door.ClassId(rawValue: "sci8")
  private static let words = "I watched the student ask a sharp question today."

  // MARK: Write Comments

  /// Write Comments on the first student, or the one at `at`, with no window.
  private func comments(_ desk: Desk, at: Int = 0) async throws -> WriteCommentsModel {
    let model = WriteCommentsModel(desk, Self.sci8)
    await model.load()
    let students = try await desk.door.readStudents(Self.sci8, order: .lastName)
    desk.commentOn = students[at].id
    try await model.read(model.asked)
    try #require(model.shown != nil && model.student?.id == students[at].id)
    return model
  }

  private func saved(_ model: WriteCommentsModel, _ student: Door.StudentId) async throws -> Door.StudentComment {
    let report = try #require(model.page?.report)
    let all = try await model.desk.door.readComments(Self.sci8, report: report)
    return try #require(all.first { $0.studentId == student })
  }

  // K22 M1 M7 F2: typed words are saved, an approval holds until the comment changes, and Escape puts it back.
  @Test func aTypedCommentIsSavedAndLosesItsApproval() async throws {
    let model = try await comments(try await PageInWindow.demoDesk(mac))
    let id = try #require(model.student?.id)
    model.beginTyping(model.shown?.words ?? "")
    model.typed(Self.words)
    await model.endTyping(isKept: true)
    try await model.read(model.asked)
    #expect(model.shown?.words == Self.words)
    model.approve()
    await model.does { _, _ in }.value
    #expect(try await saved(model, id).isApproved == true)
    #expect(model.desk.commentOn != id)
    model.desk.commentOn = id
    try await model.read(model.asked)
    model.beginTyping(Self.words)
    model.typed("Something else.")
    await model.endTyping(isKept: false)
    #expect(try await saved(model, id).isApproved == true)
    await model.press { try await $0.sentenceWritten($1, box: .strength, typed: "One more", step: "") }.value
    let now = try await saved(model, id)
    #expect(now.isApproved == false)
    try await model.read(model.asked)
    #expect(model.shown?.words.contains("One more.") == true)
    #expect(model.shown?.boxes.flatMap(\.loose).allSatisfy(\.isYours) == true)
  }

  // A5 B9: what is typed goes to the student it was typed for, whoever is opened next.
  @Test func wordsGoOnlyToTheStudentTheyWereTypedFor() async throws {
    let model = try await comments(try await PageInWindow.demoDesk(mac))
    let first = try #require(model.student?.id)
    let second = try await model.desk.door.readStudents(Self.sci8, order: .lastName)[1].id
    let before = try await saved(model, second)
    model.beginTyping(model.shown?.words ?? "")
    model.typed(Self.words)
    model.desk.commentOn = second
    try await model.read(model.asked)
    #expect(model.student?.id == second && model.visit.typing == nil)
    #expect(try await saved(model, second) == before)
    model.desk.commentOn = first
    try await model.read(model.asked)
    #expect(model.shown?.words == Self.words)
  }

  // I9 I2: a concern's words are nowhere on the page until Show, and an observation is never in the comment.
  @Test func aPrivateObservationWaitsForShow() async throws {
    let secret = "Kiwi concern 4417"
    let desk = try await PageInWindow.demoDesk(
      mac,
      setUp: "addQuickOb('sci8', getStudents('sci8')[0].id, '\(secret)', [], 'concern', null, null, {})")
    let first = try #require(
      try await desk.door.engine.value(String.self, "getStudents('sci8')[0].id"))
    desk.commentOn = Door.StudentId(rawValue: first)
    let model = WriteCommentsModel(desk, Self.sci8)
    model.open = [.observations]
    await model.load()
    try await model.read(model.asked)
    let place = try #require(model.place)
    func notes(_ uncovered: [String]) async throws -> Rules.NotesDrawn {
      try #require(
        try await model.rules.readNotes(place, studentName: "", filter: .all, search: "", uncovered: uncovered))
    }
    let covered = try await notes([])
    let note = try #require(covered.recent.first { $0.isCovered })
    #expect(note.text.isEmpty && note.isPrivate)
    #expect(try await notes([note.key]).recent.contains { $0.text == secret })
    #expect(model.shown?.words.contains(secret) == false)
    let page = PageInWindow(
      desk,
      showing: WritingPage(shown: try #require(model.page?.shown), writing: try #require(model.shown), model: model))
    defer { page.close() }
    try await page.shows(Shared.hidden)
    #expect(!page.has(secret))
  }

  // MARK: Print Reports

  /// Print Reports with its pages in a window off the screen.
  private func pages(_ desk: Desk) async throws -> (PrintReportsModel, NSWindow) {
    let report = try await desk.door.readReportShown(Self.sci8)
    let model = PrintReportsModel(desk, Self.sci8, report: report)
    let window = NSWindow(
      contentRect: NSRect(x: -9000, y: 0, width: 1000, height: 800), styleMask: .borderless, backing: .buffered,
      defer: false)
    window.isReleasedWhenClosed = false
    window.contentView = model.canvas.view
    window.orderBack(nil)
    await model.open()
    try await until { model.state?.line.isEmpty == false }
    return (model, window)
  }

  private func openBox(_ model: PrintReportsModel, in panel: PrintPanel) async throws {
    await model.print(in: panel)
    try await until { model.state?.box?.isCounting == false && (model.state?.box?.pages ?? 0) > 0 }
  }

  // S20 S24 Z2 AA1: the grade prints as the class shows it, a proficiency never as a figure. A copy is kept of what
  // printed, and none of what was cancelled.
  @Test(arguments: ["proficiency", "letter"]) func theGradePrintsAsTheClassShowsIt(_ style: String) async throws {
    let desk = try await PageInWindow.demoDesk(mac, setUp: "updateCourse('sci8', { gradingSystem: '\(style)' })")
    let (model, window) = try await pages(desk)
    defer {
      model.close()
      window.close()
    }
    let file = PrintedFile()
    try await openBox(model, in: file.panel)
    #expect(model.state?.box?.who == "one")
    let student = try #require(model.state?.box?.students.first)
    // Write Comments' figure for the same report. Under 50% is IE, but F on the class's last one.
    let students = try await desk.door.readStudents(Self.sci8, order: .lastName)
    let writing = try await comments(desk, at: try #require(students.firstIndex { $0.id == student }))
    let grade = try #require(writing.shown?.boxes.first { $0.key == .grade }?.head)
    await model.printNow(in: PrintPanel { _, _ in false })
    #expect(model.isBoxOpen && model.after == nil)
    #expect(try await desk.door.rules.readCopiesOf(Self.sci8, report: model.report).isEmpty)
    await model.printNow(in: file.panel)
    let text = try #require(PDFDocument(url: file.url)?.string)
    let name = try #require(students.first { $0.id == student }?.name)
    #expect(text.contains(name), "\(text.prefix(200))")
    if style == "letter" {
      // "F · 46.2%" on the page is "F 46.2%" on paper.
      let printed = "Course Grade \(grade.replacing(" · ", with: " "))"
      #expect(grade.contains("%") && text.contains(printed), "\(grade): \(text.suffix(200))")
    } else {
      #expect(!grade.isEmpty && !text.contains(grade), "\(grade)")
      #expect(text.contains(/Overall Proficiency [A-Z][a-z]+/), "\(text.suffix(200))")
    }
    #expect(!model.isBoxOpen && model.after?.copyId?.isEmpty == false)
    #expect(try await desk.door.rules.readCopiesOf(Self.sci8, report: model.report).count == 1)
  }

  // Z13 Z15 S23: a grade not returned yet is asked about first, and never prints by itself.
  @Test func aDraftIsAskedAboutBeforeItIsLeftOut() async throws {
    let desk = try await PageInWindow.demoDesk(
      mac, setUp: "saveReturnSettings('sci8', { student_page_enabled: true, return_grades: 'on_return' })")
    let first = try await desk.door.readStudents(Self.sci8, order: .lastName)[0]
    // One mark of theirs is changed, and not returned.
    let title = try #require(
      try await desk.door.engine.value(
        String.self,
        """
        (() => {
          const door = FullVisionDoor;
          const piece = door.readAssessments('sci8').find(one => one.scoring !== 'points' && one.rows.length);
          const cell = { classId: 'sci8', studentId: '\(first.id.rawValue)', assessmentId: piece.id };
          const level = door.readMark(cell).levels[piece.rows[0].id]?.level === 1 ? 2 : 1;
          door.setLevel(cell, piece.rows[0].id, { level, plusMinus: 0 });
          return piece.title;
        })()
        """))
    let (model, window) = try await pages(desk)
    defer {
      model.close()
      window.close()
    }
    model.does("pickOnly", first.id.rawValue)
    try await until { model.state?.shown == first.id }
    let file = PrintedFile()
    try await openBox(model, in: file.panel)
    await model.printBox(in: file.panel)
    #expect(model.drafts?.pieces.contains { $0.title == title } == true && file.name == nil)
  }

  // R23 X7: what is changed on the pages is saved by the engine, for the class.
  @Test func aChangeOnThePagesIsSavedForTheClass() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let (model, window) = try await pages(desk)
    defer {
      model.close()
      window.close()
    }
    await model.canvas.does("startFrom", ["report-card"])
    try await until { model.state?.told != nil }
    try await until {
      try await desk.door.engine.value(String.self, "getReportConfig('sci8').one?.setup ?? ''") == "report-card"
    }
    model.takeBack()
    try await until {
      try await desk.door.engine.value(String.self, "getReportConfig('sci8').one?.setup ?? ''") == ""
    }
  }
}
