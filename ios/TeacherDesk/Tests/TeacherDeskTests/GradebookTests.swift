import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The Gradebook on the Mac: the page rules' sheet, read in the app's own engine.
@MainActor @Suite(.inTime)
struct GradebookTests {
  let mac: OneMac

  init() throws { mac = try OneMac() }

  /// Demo Mode, with the Gradebook read for a grid 1200 points wide.
  private struct Opened {
    let desk: Desk
    let model: GradebookModel
    let shown: GridShown
  }

  private func opened(_ view: Rules.View = .scores) async throws -> Opened {
    let desk = try mac.desk()
    await desk.open()
    if desk.phase == .signIn { await desk.startDemo() }
    #expect(desk.phase == .open)
    let model = GradebookModel(desk)
    model.room = 1200
    await model.read()
    if view != .scores {
      model.view = view
      await model.read()
    }
    return Opened(desk: desk, model: model, shown: try #require(model.shown))
  }

  @Test func readsTheWholeSheetOnTheWebsOwnRules() async throws {
    let page = try await opened()
    let (desk, shown) = (page.desk, page.shown)
    let classId = try #require(desk.classId)
    #expect(shown.sheet.rows.count == 27)
    #expect(shown.sheet.rows.map(\.student) == (try await desk.door.readStudents(classId, order: .lastName)))
    #expect(shown.sheet.rows.allSatisfy { $0.marks.count == shown.sheet.pieces.count })
    let first = shown.sheet.rows[0]
    let piece = shown.sheet.pieces[0].assessment
    #expect(
      first.marks[0].shown
        == (try await desk.door.readCellShown(classId, studentId: first.student.id, assessmentId: piece.id)))
  }
}
