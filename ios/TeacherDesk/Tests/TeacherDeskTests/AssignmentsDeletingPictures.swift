import AppKit
import SwiftUI
import Testing

@testable import TeacherDesk
@testable import TeacherKit

extension GradebookPictures {
  /// What is asked before a rubric goes, and Recently Deleted.
  @Test(.enabled(if: folder != nil), arguments: [NSAppearance.Name.aqua, .darkAqua])
  func takesDeleting(_ look: NSAppearance.Name) async throws {
    let desk = try await PageInWindow.demoDesk(try OneMac())
    let (classId, day) = (try #require(desk.classId), look == .aqua ? "light" : "dark")
    let bank = try await desk.door.rules.readBankShown(
      classId, asked: Rules.BankAsked(isAll: false, search: "", open: [classId]), hasLoaded: false)
    let rubric = try #require(bank.bank.rows.first { $0.name == "Lab Investigation Rubric" })
    let asks = PageInWindow(
      desk, showing: DeleteRubricBox(classId: classId, id: rubric.id) { _ in }, look: look,
      size: NSSize(width: 520, height: 330))
    defer { asks.close() }
    try await asks.shows("Cancel")
    try await Task.sleep(for: .milliseconds(500))
    try take(asks.spoken.window, "delete-rubric-\(day)")
    let work = Door.AssessmentId(rawValue: "sci8a1")
    _ = try await desk.door.rules.cardMenuChose(classId, id: work, line: "delete", isSure: true)
    let list = PageInWindow(
      desk, showing: DeletedWork(classId: classId), look: look, size: NSSize(width: 520, height: 420))
    defer { list.close() }
    try await list.shows("Restore")
    try take(list.spoken.window, "deleted-\(day)")
  }
}
