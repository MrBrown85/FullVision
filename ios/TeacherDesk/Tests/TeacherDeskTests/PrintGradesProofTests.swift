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
@MainActor @Suite(.inTime)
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
  // M7: the paper and what names a student are kept for the class. The sheet starts afresh.
  @Test func keepsThePaper() async throws {
    let page = try await GradebookOpened.open(mac)
    let (desk, model) = (page.desk, page.model)
    model.openPrint()
    try await until { model.printing != nil }
    let print = try #require(model.printing)
    await print.read(desk)
    print.choices?.paper = .legal
    print.choices?.students = .name
    print.choices?.sheet = .blank
    await print.read(desk)

    let again = PrintGradesModel(page.classId, shown: nil)
    await again.read(desk)
    let choices = try #require(again.choices)
    #expect(choices.paper == .legal && choices.students == .name && choices.sheet == .grades)
  }

  // M5 M6 M8: each choice in the box changes the pages.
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
