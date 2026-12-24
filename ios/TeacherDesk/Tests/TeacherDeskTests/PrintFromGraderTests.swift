import AppKit
import PDFKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Print from the Grader's ⋯ on the Mac. Lines U1 and U2 of docs/plans/grader-parity.md.
@MainActor @Suite(.serialized)
struct PrintFromGraderTests {
  @Test("U1: Print opens over the Grader on this student alone, with the score just typed saved, and closes back to it")
  func printsTheStudentOnScreen() async throws {
    let page = try await GraderInWindow(try OneMac())
    defer { page.close() }
    let grader = try await page.open(1, GraderTests.points)
    try page.press("7")
    try await until { grader.text(in: .score) == "7" }
    grader.print()
    try await until { page.sheet?.attachedSheet?.isVisible == true }
    #expect(try await page.saved(1, GraderTests.points).points == 7)
    let box = PrintRubricsModel(try #require(grader.printing), page.desk)
    defer { box.close() }
    try await until {
      await box.read()
      return box.box != nil
    }
    #expect(box.wanted?.picked == [try page.at(1, GraderTests.points).cell.studentId])
    #expect(box.box?.pages == 1)
    grader.printing = nil
    try await until { page.sheet?.attachedSheet == nil }
    #expect(page.sheet?.isVisible == true && page.grader === grader)
  }

  @Test("U2: once printed, the stamp is by the name with the Grader still open, and a level changed after turns it")
  func saysItWasPrinted() async throws {
    let file = PrintedFile()
    defer { try? FileManager.default.removeItem(at: file.url) }
    let page = try await GraderInWindow(try OneMac(), printPanel: file.panel)
    defer { page.close() }
    let grader = try await page.open(0, GraderTests.rubric)
    #expect(grader.shown.bar.printed == nil)
    grader.print()
    try await until { page.question?.canPress("Print 1 Page") == true }
    try page.question?.press("Print 1 Page")
    try await until { grader.shown.bar.printed != nil }
    let printed = try #require(grader.shown.bar.printed)
    #expect(!printed.isChanged && PDFDocument(url: file.url)?.pageCount == 1)
    try await until { page.sheet?.attachedSheet == nil }
    try await until { page.spoken.words.contains(printed.words) }
    try snap(page, "printed")

    // The class holds its grades: a new level turns it once it is returned, and nobody else's was printed.
    let card = try #require(grader.shown.cards.first)
    grader.pick(try #require(card.levels.first { !$0.isChosen }).key, on: card.rowId, for: grader.shown.cell)
    try await until { grader.shown.returning?.mark == Rules.GraderLabels.draft }
    try await page.settle()
    #expect(grader.shown.bar.printed == printed)
    try page.spoken.press(Rules.GraderLabels.returnNext)
    try await until { try grader.shown.cell == page.at(1, GraderTests.rubric).cell }
    #expect(grader.shown.bar.printed == nil)
    grader.step(\.previous)
    try await until { grader.shown.bar.printed?.isChanged == true }
    try await until { page.spoken.words.contains("Changed Since Printed") }
    try snap(page, "changed")
  }

  @Test("V1: Print on a Gradebook title opens the Mac's own box, on that work, with a score still in its box saved")
  func printsFromAGradebookTitle() async throws {
    let page = try await GraderInWindow(try OneMac())
    defer { page.close() }
    let at = try page.at(1, GraderTests.points).cell
    let work = Rules.Work(classId: at.classId, assessmentId: at.assessmentId, shown: [])
    #expect(await page.grid.model.choose(.print, on: work) == nil)
    try await until { page.window.attachedSheet?.isVisible == true }
    #expect(page.desk.printing?.assessmentId == at.assessmentId && page.desk.place == .page(.gradebook))
    try await until { page.spoken.words.contains("Print Scores") }
  }

  private func snap(_ page: GraderInWindow, _ name: String) throws {
    guard GradebookPictures.folder != nil else { return }
    try GradebookPictures().take(try #require(page.sheet), "grader-stamp-\(name)")
  }
}
