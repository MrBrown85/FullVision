import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

extension GradebookPictures {
  /// Assignments by day and by night, in a usual window and in the narrowest, with one card open and one folder closed.
  @Test(.enabled(if: folder != nil), arguments: [NSAppearance.Name.aqua, .darkAqua])
  func takesAssignments(_ look: NSAppearance.Name) async throws {
    for width in [1440, DeskWindow.narrowest] {
      let page = try await AssignmentsInWindow.demo(try OneMac(), look: look, width: width)
      defer { page.close() }
      let folders = try await page.rules().folders.filter { $0.isOpen && !$0.cards.isEmpty }
      try #require(folders.count > 1)
      try await page.shows(folders[1].cards[0].title)
      try await page.fold(folders[1].name, open: false)
      try await page.fold(folders[0].cards[0].title, open: true)
      try await Task.sleep(for: .milliseconds(500))
      try take(page.spoken.window, "assignments-\(Int(width))-\(look == .aqua ? "light" : "dark")")
    }
  }
}
