import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Faults found in the Mac Gradebook, each kept from coming back: docs/plans/gradebook-parity.md.
@MainActor
struct GradebookFaultTests {
  let mac: OneMac

  init() throws { mac = try OneMac() }

  // A3: a term chosen on another page does not carry over: the Gradebook is always the year so far.
  @Test func aTermChosenElsewhereDoesNotCarryOver() async throws {
    let page = try await GradebookOpened.open(mac)
    let grades = page.shown.sheet.rows.map(\.overall)
    try await page.desk.door.showTerm(page.classId, term: 1)
    #expect(
      try await page.desk.door.readOverall(page.classId, studentId: page.shown.sheet.rows[0].student.id) != grades[0])
    let next = GradebookModel()
    next.room = 1200
    await next.read(page.desk)
    #expect(next.sheet?.rows.map(\.overall) == grades)
    #expect(try await page.desk.door.readTermShown(page.classId) == nil)
  }
}
