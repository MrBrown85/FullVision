import AppKit
import SwiftUI
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.ReportingLabels

/// Write Comments, pressed in its window: Generate, the class's lines, the Comment Bank, and where it opens
/// (docs/plans/reporting-parity.md).
@MainActor
struct ReportingWriteTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  private static let sci8 = Door.ClassId(rawValue: "sci8")

  private struct Opened {
    let model: WriteCommentsModel
    let page: PageInWindow
    let student: Door.StudentId

    /// The page as it now is.
    @MainActor func read() async throws { try await model.read(model.asked) }
  }

  private struct Writing: View {
    let model: WriteCommentsModel

    var body: some View {
      if let shown = model.page?.shown, let writing = model.shown {
        WritingPage(shown: shown, writing: writing, model: model)
          .reads(model.asked) { [asked = model.asked] in try await model.read(asked) }
      }
    }
  }

  /// `student`: an expression for their id.
  private func open(_ student: String = "getStudents('sci8')[0].id", setUp: String? = nil) async throws -> Opened {
    let desk = try await PageInWindow.demoDesk(mac, setUp: setUp)
    let id = Door.StudentId(rawValue: try #require(try await desk.door.engine.value(String.self, student)))
    desk.commentOn = id
    let model = WriteCommentsModel(desk, Self.sci8)
    model.open = Set(Rules.BoxKey.allCases)
    await model.load()
    try await model.read(model.asked)
    try #require(model.shown != nil && model.student?.id == id)
    return Opened(model: model, page: PageInWindow(desk, showing: Writing(model: model)), student: id)
  }

  private func saved(_ opened: Opened) async throws -> String {
    let report = try #require(opened.model.page?.report)
    let all = try await opened.model.desk.door.readComments(Self.sci8, report: report)
    return try #require(all.first { $0.studentId == opened.student }).text ?? ""
  }

  // K1 G1 F2 K14: Generate writes what the marks say, saves it as it shows, and leaves the teacher's own sentence in.
  @Test func generateWritesFromTheMarksAndKeepsTheTeachersOwn() async throws {
    let opened = try await open()
    defer { opened.page.close() }
    let before = try await saved(opened)
    let mine = "She fixed the kiwi press by herself."
    await opened.model.press { try await $0.sentenceWritten($1, box: .strength, typed: mine, step: "") }.value
    try await opened.read()
    try opened.page.spoken.press(Labels.generateAgain)
    try await until {
      let now = try await saved(opened)
      return !now.isEmpty && !now.contains(before)
    }
    try await opened.read()
    let words = try await saved(opened)
    #expect(opened.model.shown?.words == words && words.contains(mine))
    #expect(words.hasPrefix(opened.model.studentName))
    // The grade it names is the student's, in words and never a figure.
    let facts = try #require(opened.model.shown?.boxes.first { $0.key == .grade })
    let level = try await opened.model.desk.door.rules.readOverviewTab(
      Self.sci8, studentId: opened.student, filter: .all, competency: "", isWhole: true
    ).overview.now.beside.lowercased()
    let grade = try #require(facts.facts.flatMap(\.lines).first?.text)
    #expect(words.contains(grade) && grade.lowercased().contains(level) && !words.contains(facts.head))
    // Undo brings back the comment there was.
    opened.model.takeBack()
    try await until { try await saved(opened).contains(before) }
  }

  // K38: with nothing marked, a typed comment is left alone, and the page says why only once Generate is pressed.
  @Test func generateWithNothingMarkedLeavesATypedCommentAlone() async throws {
    let opened = try await open(
      """
      (saveStudents('sci8', getStudents('sci8').concat([
        { ...getStudents('sci8')[0], id: 'nova', firstName: 'Nova', lastName: 'Zed', preferred: 'Nova',
          designations: [] },
      ])), 'nova')
      """)
    defer { opened.page.close() }
    let why = "No marked work for Nova yet"
    #expect(!opened.page.has(why))
    opened.model.beginTyping("")
    opened.model.typed("Nova has just joined us.")
    await opened.model.endTyping(isKept: true)
    try await opened.page.shows(Labels.generateAgain)
    try opened.page.spoken.press(Labels.generateAgain)
    try await opened.page.shows(why)
    #expect(try await saved(opened) == "Nova has just joined us.")
  }

  // F16: a support sentence opens its menu, and its row keeps the line's words.
  @Test func aSupportSentenceOpensTheClassesLines() async throws {
    let opened = try await open()
    defer { opened.page.close() }
    let menu = try #require(
      opened.model.shown?.boxes.flatMap(\.facts).compactMap(\.classLine).first { $0.kind == .support }?.menu)
    let line = try #require(menu.choices.first)
    await opened.model.does { try await $0.lineTicked($1, kind: .support, line: line.id, isOn: true) }.value
    await opened.model.does { try await $0.linePicked($1, kind: .support, line: line.id) }.value
    try await opened.read()
    let sentence = try #require(
      opened.model.shown?.boxes.flatMap(\.facts).first { $0.classLine?.kind == .support }?.lines.first?.text)
    try await opened.page.shows(sentence)
    let windows = opened.page.spoken.window.childWindows?.count ?? 0
    try opened.page.spoken.press(sentence)
    try await until { opened.page.spoken.window.childWindows?.count ?? 0 > windows }
    #expect(opened.page.has(sentence))
  }

  // L42: Use on the class's closing sentence puts it back in a comment it was taken out of.
  @Test func useBringsTheClosingSentenceBack() async throws {
    let opened = try await open()
    defer { opened.page.close() }
    let closing = "Thank you for a good term, kiwi."
    await opened.model.does { try await $0.lineSaved($1, isLate: false, text: closing) }.value
    try await opened.read()
    let place = try #require(opened.model.place)
    #expect(try await !saved(opened).contains(closing))
    let bank = PageInWindow(
      opened.model.desk, showing: BankSheet(model: opened.model, place: place, part: .closing, gap: -1),
      size: NSSize(width: 820, height: 700))
    defer { bank.close() }
    try await bank.shows(closing)
    try bank.spoken.press(Labels.useIt)
    try await until { try await saved(opened).contains(closing) }
    try await bank.shows(Labels.inTheComment)
  }

  // N40: a bank sentence picked for a part a report must have counts as that part.
  @Test func aSentencePickedForARequiredPartCountsAsIt() async throws {
    let opened = try await open()
    defer { opened.page.close() }
    await opened.model.does { _ = try await $0.basisChosen($1, basis: .ie) }.value
    try await opened.read()
    func asked() -> Rules.RequiredDrawn? {
      opened.model.shown?.boxes.flatMap(\.required).first { $0.at < 0 && $0.canWrite }
    }
    let part = try #require(asked())
    let place = try #require(opened.model.place)
    let bank = PageInWindow(
      opened.model.desk,
      showing: BankSheet(model: opened.model, place: place, part: part.bankPart, gap: -1, step: part.step),
      size: NSSize(width: 820, height: 700))
    defer { bank.close() }
    try await until { bank.spoken.canPress(Labels.useIt) }
    try bank.spoken.press(Labels.useIt)
    try await until {
      try await opened.read()
      return asked()?.step != part.step
    }
  }

  // A1 A4: it opens on Write Comments, on the student last open in the class, after a quit too.
  @Test func itOpensOnWriteCommentsWithTheLastStudent() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let third = try await desk.door.readStudents(Self.sci8, order: .lastName)[2]
    let page = PageInWindow(desk, at: .page(.reporting))
    try await page.shows(Labels.teacherComment)
    desk.commentOn = third.id
    try await until {
      try await desk.door.engine.value(String.self, "localStorage.getItem('gb-tq-student-sci8')") == third.id.rawValue
    }
    desk.isPrintingReports = true
    try await page.shows(Rules.PrintReportsLabels.wholeClass)
    desk.place = .page(.dashboard)
    try await until { !desk.isPrintingReports }
    page.close()

    let again = try await PageInWindow.demoDesk(mac)
    let opened = PageInWindow(again, at: .page(.reporting))
    defer { opened.close() }
    try await until { again.commentOn == third.id }
    try await opened.shows(Labels.teacherComment)
  }

  // B8: beside Reporting the list says the last day its grades count.
  @Test func theListSaysWhereItsGradesStop() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let page = PageInWindow(
      desk, showing: GradesUntil(classId: Self.sci8, report: 1), size: NSSize(width: 300, height: 80))
    defer { page.close() }
    let term = try #require(try await desk.door.readTerms(Self.sci8).first { $0.number == 1 })
    let ends = try Date(term.ends, strategy: .iso8601.year().month().day())
    let style = Date.FormatStyle(locale: Locale(identifier: "en_US"), timeZone: .gmt).month(.abbreviated).day()
    try await page.shows("Grades to \(ends.formatted(style))")
  }
}
