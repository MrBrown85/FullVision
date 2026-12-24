import AppKit
import Foundation
import PDFKit
import SwiftUI
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Print Grades on the Mac, printed to a file through the same print job, with no print window: lines M1 to M12 of
/// docs/plans/gradebook-parity.md. What each choice puts on a page is in features/grades-print/tests.
@MainActor
struct PrintGradesProofTests {
  let mac: OneMac
  init() throws { mac = try OneMac() }

  private struct Opened {
    let desk: Desk
    let model: PrintGradesModel
    let window: NSWindow
  }

  /// Demo Mode's class, with the box's pages in a window off the screen.
  private func open(shown: [Door.AssessmentId]? = nil) async throws -> Opened {
    let desk = try mac.desk()
    await desk.open()
    if desk.phase == .signIn { await desk.startDemo() }
    let model = PrintGradesModel(try #require(desk.classId), shown: shown)
    await model.read(desk)
    let window = NSWindow(
      contentRect: NSRect(x: -9000, y: 0, width: 400, height: 400), styleMask: .borderless, backing: .buffered,
      defer: false)
    window.isReleasedWhenClosed = false
    window.contentView = try #require(model.paper).view
    window.orderBack(nil)
    return Opened(desk: desk, model: model, window: window)
  }

  struct Case: Sendable {
    let sheet: Rules.PrintChoices.Sheet
    let paper: Rules.PrintChoices.Paper
    let pages: Int
  }

  // M2 M7 M9 M12
  @Test(arguments: [
    Case(sheet: .grades, paper: .letter, pages: 4), Case(sheet: .grades, paper: .legal, pages: 4),
    Case(sheet: .blank, paper: .letter, pages: 4), Case(sheet: .blank, paper: .legal, pages: 4),
    Case(sheet: .attendance, paper: .letter, pages: 1), Case(sheet: .attendance, paper: .legal, pages: 1),
  ])
  func printsThePagesItCounts(_ one: Case) async throws {
    let opened = try await open()
    let (desk, model) = (opened.desk, opened.model)
    defer { opened.window.close() }
    model.choices?.sheet = one.sheet
    model.choices?.paper = one.paper
    let file = PrintedFile()
    #expect(await model.print(desk, in: file.panel))
    let box = try #require(model.box)
    #expect(box.pages.count == one.pages && file.name == box.fileName)
    let printed = try #require(PDFDocument(url: file.url))
    try #require(printed.pageCount == one.pages)
    let students = try await desk.door.readStudents(try #require(desk.classId), order: .lastName)
    let (first, last) = (try #require(students.first).lastName, try #require(students.last).lastName)
    for at in 0..<printed.pageCount {
      let page = try #require(printed.page(at: at))
      #expect(page.bounds(for: .mediaBox).size == NSSize(width: 612, height: one.paper == .legal ? 1008 : 792))
      let text = try #require(page.string)
      #expect(text.contains(box.pages[at].at) && text.contains(first) && text.contains(last))
    }
  }
}

extension PrintGradesProofTests {
  // B16 M1: ⋯ opens the box over the Gradebook. Return prints and closes it, Escape closes it, and Cancel in the Mac's own
  // print window leaves it open.
  @Test func opensOverTheGradebookAndClosesOncePrinted() async throws {
    let desk = try mac.desk()
    await desk.open()
    await desk.startDemo()
    let file = PrintedFile()
    var asked = 0
    let panel = PrintPanel { job, window in
      asked += 1
      return asked == 1 ? false : await file.panel.run(job, window)
    }
    let page = try await GradebookWindow(desk, printPanel: panel)
    defer { page.close() }
    try await until { page.sheet?.rows.count == 27 }
    let box = try await page.openPrintGrades()
    try await page.pressReturn(in: box)
    try await until { asked == 1 }
    try await Task.sleep(for: .milliseconds(300))
    #expect(page.printBox === box)
    try await page.pressReturn(in: box)
    try await until { page.printBox == nil }
    let again = try await page.openPrintGrades()
    try page.press("\u{1B}", code: 53, in: again)
    try await until { page.printBox == nil }
    #expect(asked == 2 && PDFDocument(url: file.url)?.pageCount == 4)
  }

  // A change on its way as the box opens reads it again before the first read is done. It keeps the one page it shows,
  // and prints that: with a second, in no window, Print did nothing.
  @Test func aChangeAsItOpensLeavesItOnePage() async throws {
    let desk = try mac.desk()
    await desk.open()
    if desk.phase == .signIn { await desk.startDemo() }
    let model = PrintGradesModel(try #require(desk.classId), shown: nil)
    let window = NSWindow(
      contentRect: NSRect(x: -9000, y: 0, width: 400, height: 400), styleMask: .borderless, backing: .buffered,
      defer: false)
    window.isReleasedWhenClosed = false
    defer { window.close() }
    var reading = 12
    for wait in 0..<reading {
      Task {
        try? await Task.sleep(for: .milliseconds(wait * 5))
        await model.read(desk)
        reading -= 1
      }
    }
    var papers: [SheetPaper] = []
    while reading > 0 {
      if let paper = model.paper, papers.last !== paper { papers.append(paper) }
      // As the box does: the first is what the teacher sees.
      if window.contentView !== papers.first?.view, let first = papers.first { window.contentView = first.view }
      try await Task.sleep(for: .milliseconds(1))
    }
    window.orderBack(nil)
    #expect(papers.count == 1)
    let file = PrintedFile()
    #expect(await model.print(desk, in: file.panel))
    #expect(PDFDocument(url: file.url)?.pageCount == 4)
  }

  // M3 M4 M7: what the filters leave can be printed alone. The paper and what names a student are kept for the class; the
  // sheet and its dates start afresh.
  @Test func takesTheFiltersAndKeepsThePaper() async throws {
    let page = try await GradebookOpened.open(mac)
    let (desk, model) = (page.desk, page.model)
    #expect(model.sheet?.filtered == nil)
    let category = try #require(try await desk.door.readCategories(page.classId).first)
    model.filter(categories: [category.id])
    await model.read()
    let filtered = try #require(model.sheet?.filtered)
    #expect(filtered.count == model.sheet?.pieces.count)

    model.openPrint()
    try await until { model.printing != nil }
    let print = try #require(model.printing)
    await print.read(desk)
    let all = try #require(print.box)
    #expect(all.options.work.map(\.id) == ["all", "shown", "pick"])
    print.choices?.work = .shown
    print.choices?.paper = .legal
    print.choices?.students = .name
    print.choices?.sheet = .blank
    await print.read(desk)
    #expect(print.box?.summary.contains("\(filtered.count) Columns") == true && print.box?.summary != all.summary)

    let again = PrintGradesModel(page.classId, shown: nil)
    await again.read(desk)
    let choices = try #require(again.choices)
    #expect(choices.paper == .legal && choices.students == .name && choices.sheet == .grades && choices.work == .all)
    #expect(again.box?.options.work.map(\.id) == ["all", "pick"])
  }

  // M3 M5 M6 M8 M10: each choice in the box changes the pages.
  @Test func everyChoiceReachesThePages() async throws {
    let opened = try await open()
    let (desk, model) = (opened.desk, opened.model)
    defer { opened.window.close() }
    func pages(_ change: (inout Rules.PrintChoices) -> Void) async throws -> String {
      var choices = try #require(model.choices)
      change(&choices)
      model.choices = choices
      await model.read(desk)
      return try #require(model.box).pages.map(\.html).joined()
    }
    let parts = ["Final Grade", "Class Average", ">L</b>", "STU-201", "Adeyemi, Cece"]
    let first = try await pages { _ in }
    #expect(parts.allSatisfy(first.contains))
    let fewer = try await pages {
      ($0.finalGrade, $0.average, $0.late) = (false, false, false)
      ($0.students, $0.sortBy, $0.scoresAs) = (.name, .first, .percent)
    }
    #expect(!parts.contains(where: fewer.contains) && fewer.contains("Cece Adeyemi"))
    // A completion column's average is a percent whatever the scores are.
    #expect(fewer.count { $0 == "%" } > 20 * first.count { $0 == "%" })
    let all = try #require(model.box?.picks.count)
    let dated = try await pages { ($0.term, $0.from, $0.to) = ("custom", "2026-09-01", "2026-09-30") }
    #expect(dated.contains("Sep 1 – Sep 30, 2026") && (model.box?.picks.count ?? all) < all)
    _ = try await pages { $0.work = .pick }
    #expect(model.box?.summary.contains("Blank Grid") == true && model.box?.pages.count == 1)
  }

  // A page that can't be loaded leaves out the picture, and the box still opens.
  @Test(.timeLimit(.minutes(1))) func opensWithoutItsPicture() async throws {
    let folder = try Scratch.made()
    for file in ["door-pack.js", "curriculum.json"] {
      try FileManager.default.copyItem(at: OneMac.pack.appending(path: file), to: folder.appending(path: file))
    }
    let page = folder.appending(path: "print-page.html")
    try Data().write(to: page)
    try FileManager.default.setAttributes([.posixPermissions: 0], ofItemAtPath: page.path)
    let desk = try mac.desk(resources: try #require(Bundle(path: folder.path)))
    await desk.open()
    await desk.startDemo()
    let model = PrintGradesModel(try #require(desk.classId), shown: nil)
    await model.read(desk)
    #expect(model.paper == nil && model.box?.pages.count == 4)
  }

  // Custom Dates: a field with no stepper, the one style the Mac draws with room after the date.
  @Test func theDatesClearTheirFields() async throws {
    let opened = try await open()
    defer { opened.window.close() }
    opened.model.choices?.term = "custom"
    await opened.model.read(opened.desk)
    let (choices, box) = (try #require(opened.model.choices), try #require(opened.model.box))
    let settings = NSHostingView(rootView: PrintSettings(choices: .constant(choices), box: box))
    settings.frame = NSRect(x: 0, y: 0, width: 459, height: 480)
    opened.window.contentView = settings
    settings.layoutSubtreeIfNeeded()
    func pickers(in view: NSView) -> [NSDatePicker] {
      view.subviews.flatMap { ($0 as? NSDatePicker).map { [$0] } ?? pickers(in: $0) }
    }
    let dates = pickers(in: settings)
    #expect(dates.count == 2 && dates.allSatisfy { $0.datePickerStyle == .textField })
  }
}

/// A print job sent to a file, with nothing on the screen.
@MainActor
final class PrintedFile {
  let url = Scratch.file("pdf")
  private(set) var name: String?

  var panel: PrintPanel {
    PrintPanel { [self] job, window in
      name = job.jobTitle
      (job.showsPrintPanel, job.showsProgressPanel) = (false, false)
      job.printInfo.jobDisposition = .save
      job.printInfo.dictionary()[NSPrintInfo.AttributeKey.jobSavingURL] = url
      return await PrintPanel().run(job, window)
    }
  }
}
