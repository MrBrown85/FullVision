import AppKit
import PDFKit
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.PrintReportsLabels

/// What Print Reports saves, read back from the app's engine, and what it prints of a grade not returned
/// (docs/plans/reporting-print-parity.md).
@MainActor @Suite(.inTime)
struct PrintReportsSavesTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  private static let sci8 = Door.ClassId(rawValue: "sci8")

  private struct Opened {
    let desk: Desk
    let model: PrintReportsModel
    let page: PageInWindow

    @MainActor func close() {
      model.close()
      page.close()
    }
    /// The class's saved setup, as text.
    @MainActor func saved(_ expression: String = "getReportConfig('sci8')?.one") async throws -> String {
      try await desk.door.engine.value(String.self, "JSON.stringify(\(expression) ?? null)") ?? ""
    }
  }

  private func open(setUp: String? = nil) async throws -> Opened {
    let desk = try await PageInWindow.demoDesk(mac, setUp: setUp)
    let model = PrintReportsModel(desk, Self.sci8, report: try await desk.door.readReportShown(Self.sci8))
    let page = PageInWindow(desk, showing: CanvasShown(canvas: model.canvas))
    await model.open()
    try await until { model.state?.line.isEmpty == false }
    return Opened(desk: desk, model: model, page: page)
  }

  // P12 R9 R14 Y1: paper, a feedback switch, and a part switched off for one student alone.
  @Test func eachChoiceIsSavedForWhomItIsMeant() async throws {
    let opened = try await open()
    let model = opened.model
    defer { opened.close() }
    await model.canvas.does("paper", ["legal"])
    try await until { try await opened.saved("getViewPref('gb-report-paper-sci8')").contains("legal") }
    #expect(try await !opened.saved().contains(#""observations":true"#))
    await model.canvas.does("turnFeedback", ["observations", "true"])
    try await until { try await opened.saved().contains(#""observations":true"#) }
    let student = try #require(model.state?.shown).rawValue
    await model.canvas.does("forStudent", ["true"])
    try await until { model.state?.panel.isForStudent == true }
    await model.canvas.does("turnPart", ["assessments", "false"])
    try await until { try await opened.saved("getReportConfig('sci8')?.one?.perStudent").contains(student) }
    let alone = try await opened.saved("getReportConfig('sci8')?.one?.perStudent")
    #expect(alone.contains("assessments"))
    // The class keeps the part, and so does the next student.
    #expect(try await opened.saved("getReportConfig('sci8')?.one?.parts").contains("assessments"))
    #expect(model.state?.panel.on.contains { $0.key == .assessments } == false)
    await model.canvas.does("step", ["1"])
    try await until { model.state?.shown?.rawValue != student }
    #expect(model.state?.panel.on.contains { $0.key == .assessments } == true)
  }

  // Z5: the Name is the class's, and Cancel puts it back.
  @Test func cancelPutsTheNameBack() async throws {
    let opened = try await open()
    let model = opened.model
    defer { opened.close() }
    let before = try await opened.saved()
    let never = PrintPanel { _, _ in false }
    await model.print(in: never)
    try await until { model.state?.box?.isCounting == false && model.state?.box?.isFirstName == false }
    await model.canvas.does("setFirstName", ["true"])
    try await until { model.state?.box?.isFirstName == true }
    try await until { try await opened.saved() != before }
    model.closeBox()
    try await until { model.state?.panel.on.isEmpty == false && model.state?.box == nil }
    try await until { try await !opened.saved().contains("first") }
  }

  // Z14 Z15 Z20 S23: what prints with the drafts left out, and what prints once they are returned.
  @Test(arguments: [false, true]) func aDraftPrintsOnlyOnceItIsReturned(_ returns: Bool) async throws {
    let opened = try await open(
      setUp: """
        (() => {
          saveReturnSettings('sci8', { student_page_enabled: true, return_grades: 'on_return' });
          const door = FullVisionDoor;
          const { id: studentId } = door.readStudents('sci8', 'lastName')[0];
          const piece = door.readAssessments('sci8').find(one => one.scoring === 'points');
          door.setPoints({ classId: 'sci8', studentId, assessmentId: piece.id }, 1);
          return piece.title;
        })()
        """)
    let (desk, model) = (opened.desk, opened.model)
    defer { opened.close() }
    let first = try await desk.door.readStudents(Self.sci8, order: .lastName)[0]
    await model.canvas.does("pickOnly", [first.id.rawValue])
    try await until { model.state?.shown == first.id }
    let piece = try #require(
      try await desk.door.readAssessments(Self.sci8).first { $0.scoring == .points })
    let mark = "1 / \(Int(try #require(piece.outOf)))"
    let file = PrintedFile()
    await model.print(in: file.panel)
    try await until { model.state?.box?.isCounting == false && model.state?.box?.pages ?? 0 > 0 }
    await model.printBox(in: file.panel)
    #expect(model.drafts != nil && file.name == nil)
    if returns {
      await model.returnThenPrint(in: file.panel)
    } else {
      await model.printWithoutDrafts(in: file.panel)
    }
    let text = try #require(PDFDocument(url: file.url)?.string)
    #expect(text.contains(mark) == returns, "\(mark) in \(text)")
    // Didn't Print takes the copy away.
    #expect(try await desk.door.rules.readCopiesOf(Self.sci8, report: model.report).count == 1)
    model.didNotPrint()
    try await until { try await desk.door.rules.readCopiesOf(Self.sci8, report: model.report).isEmpty }
    let left = try await desk.door.rules.readDraftsLeftOut(Self.sci8, report: model.report, students: [first.id])
    #expect((left == nil) == returns)
  }
}
