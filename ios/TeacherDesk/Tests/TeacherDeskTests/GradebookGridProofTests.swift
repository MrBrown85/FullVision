import AppKit
import Foundation
import ObjectiveC
import SwiftUI
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The grid itself on the Mac, and its Class Average: lines C and L of docs/plans/gradebook-parity.md.
@MainActor @Suite(.inTime)
struct GradebookGridProofTests {
  let mac: OneMac

  init() throws { mac = try OneMac() }

  private func demo() async throws -> GradebookWindow {
    let desk = try mac.desk()
    await desk.open()
    if desk.phase == .signIn { await desk.startDemo() }
    let page = try await GradebookWindow(desk)
    try await until { page.sheet?.rows.count == 27 }
    return page
  }

  // C5: Overall sorts lowest first, then highest: by level in Demo Mode's Proficiency class, by % in a Letter class.
  @Test(arguments: [true, false])
  func overallSortsLowestThenHighest(isLetter: Bool) async throws {
    if isLetter { try OneClassChanged().serve(mac) }
    let page = isLetter ? try await GradebookWindow(try await mac.signedIn()) : try await demo()
    defer { page.close() }
    try await until { page.sheet?.rows.isEmpty == false }
    func shown() throws -> [Double] {
      try #require(page.sheet).rows.compactMap { row in
        let words = row.overall.grades.first?.text ?? "0"
        #expect(words.contains("%") == isLetter)
        return Double(words.split(separator: " ").last?.filter { "0123456789.".contains($0) } ?? "")
      }
    }
    try page.click(page.sortByOverall())
    try await until { page.sheet?.sorts.overallTip.contains("lowest first. Click for") == true }
    let low = try shown()
    #expect(low == low.sorted() && Set(low).count > 2 && low.count == page.sheet?.rows.count)
    try page.click(page.sortByOverall())
    try await until { page.sheet?.sorts.overallTip.contains("highest first. Click for") == true }
    #expect(try shown() == low.sorted(by: >))
  }
}

/// The Class Average on the Mac: lines L1 and L2.
@MainActor @Suite(.inTime)
struct GradebookAverageProofTests {
  // L1: every average is calc.ts's: a student counts once, Excused is out, and Missing follows the grading style.
  @Test(arguments: ["letter", "proficiency"])
  func averagesCountEachStudentOnceAndFollowTheStyle(_ style: String) async throws {
    var one = try OneClassChanged()
    one.course["grading_system"] = style
    let (desk, model) = try await OneClassChanged.read(one)
    // "1.1 Causes of the War", on two competencies: 4, 3, 2, 3 and 2.
    let column = try #require(model.sheet?.pieces.firstIndex { $0.assessment.title.hasPrefix("1.1") })
    let average = { model.sheet?.pieces[column].columns[0].average.first }
    let isLetter = style == "letter"
    #expect(average() == (isLetter ? "70%" : "2.8"))
    let row = try #require(model.sheet?.rows.first { $0.student.lastName == "Haddad" })
    let cell = Door.Cell(
      classId: try #require(desk.classId), studentId: row.student.id,
      assessmentId: try #require(model.sheet).pieces[column].assessment.id)
    #expect(try await desk.door.setStatus(cell, status: .excused).saved)
    await model.read()
    #expect(average() == (isLetter ? "63%" : "2.5"))
    #expect(try await desk.door.setStatus(cell, status: .missing).saved)
    await model.read()
    #expect(average() == (isLetter ? "50%" : "2.5"))
  }

  // L2: the class's own Overall is at the foot of the Overall column.
  @Test func theClasssOverallIsAtTheFootOfTheOverallColumn() async throws {
    let page = try await GradebookOpened.open(try OneMac())
    let sheet = page.shown.sheet
    let grades = sheet.rows.compactMap(\.overall.sortsBy)
    #expect(sheet.classOverall.text == String(format: "%.1f", grades.reduce(0, +) / Double(grades.count)))
    let grid = GridScroll(page.shown, page.model, corner: NSView())
    grid.frame = NSRect(x: 0, y: 0, width: 1200, height: 700)
    let said = try #require(grid.cells.accessibilityCell(forColumn: 0, row: 27) as? GridElement)
    #expect(said.accessibilityValue() as? String == sheet.classOverall.text)
  }
}
