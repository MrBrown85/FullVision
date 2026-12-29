import AppKit
import Foundation
import Testing

@testable import TeacherDesk
@testable import TeacherKit

extension GradebookPictures {
  /// A class of 30 in a usual window, from the top and at the end: the Class Average row stays in sight.
  @Test(.enabled(if: folder != nil)) func takesThirty() async throws {
    let desk = try OneMac().desk()
    await desk.open()
    if desk.phase == .signIn { await desk.startDemo() }
    let page = try await GradebookWindow(desk, height: 900)
    defer { page.close() }
    let window = try #require(page.search?.window)
    window.appearance = NSAppearance(named: .aqua)
    try await until { page.sheet?.rows.count == 27 }
    let id = try #require(desk.classId)
    for (first, last) in [("Test", "One"), ("Test", "Two"), ("Test", "Three")] {
      _ = try await desk.door.addStudent(
        id, typed: .init(firstName: first, lastName: last, preferred: "", pronouns: "", number: "", born: "", codes: [])
      )
    }
    try await until { page.sheet?.rows.count == 30 }
    try await Task.sleep(for: .milliseconds(500))
    try take(window, "class-of-30")
    page.grid?.reveal(Rules.Place(row: 29, column: 3))
    try await Task.sleep(for: .milliseconds(300))
    try take(window, "class-of-30-end")
  }
}
