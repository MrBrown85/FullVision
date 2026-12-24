import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Delete Assessment, in the menu on a title in the Mac's Gradebook (docs/plans/gradebook-parity.md, G11).
@MainActor
struct GradebookDeleteTests {
  let mac: OneMac
  init() throws { mac = try OneMac() }

  // G11: Cancel deletes nothing, Yes moves the work to Recently Deleted, and Undo brings every score back.
  @Test func workIsDeletedOnlyOnceAskedAndUndoBringsItsScoresBack() async throws {
    let page = try await GridInWindow(mac)
    let id = "sci8a21"
    func scores() throws -> [String] {
      let column = try page.column(id)
      return page.sheet.rows.indices.map { page.mark($0, column).shown.text }
    }
    func deleted() async throws -> [String] {
      try await page.desk.door.engine.value(
        [String].self, "RecentlyDeleted.list('sci8').then(({ rows }) => rows.map(row => row.id))") ?? []
    }
    func isThere() -> Bool { page.sheet.pieces.contains { $0.assessment.id.rawValue == id } }
    let before = try scores()
    #expect(before.contains { $0.contains(where: \.isNumber) })
    let work = try page.work(try page.column(id))
    #expect((await page.grid.menus.title(work)).groups.last?.map(\.name) == ["Delete Assessment"])
    page.grid.menus.titleChose(.delete, work)
    try await until { page.model.asked != nil }
    let asked = try #require(page.model.asked)
    #expect(asked.question.title == "Delete “Light Refraction Lab”?" && asked.question.yes == "Delete")
    // Cancel only puts the question away.
    page.model.asked = nil
    try await page.settle()
    #expect(try scores() == before)
    #expect(try await deleted().isEmpty)
    page.grid.menus.titleChose(.delete, work)
    try await until { page.model.asked != nil }
    await page.model.asked?.yes()
    try await page.settle()
    #expect(!isThere() && page.model.told?.words == "Deleted “Light Refraction Lab”")
    #expect(try await deleted() == [id])
    page.model.takeBack()
    try await until {
      try await page.settle()
      return isThere()
    }
    #expect(try scores() == before)
    #expect(try await deleted().isEmpty)
  }
}
