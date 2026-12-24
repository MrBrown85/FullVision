import AppKit
import SwiftUI
import Testing

@testable import TeacherDesk
@testable import TeacherKit

extension GradebookPictures {
  /// The Work Wall as it opens and by name, in a usual window and in the narrowest, and the card a student's rests on.
  @Test(.enabled(if: folder != nil), arguments: [NSAppearance.Name.aqua, .darkAqua])
  func takesWorkWall(_ look: NSAppearance.Name) async throws {
    let desk = try await PageInWindow.demoDesk(try OneMac())
    let model = AssignmentsModel(desk, try #require(desk.classId))
    try await model.read()
    let day = look == .aqua ? "light" : "dark"
    for (title, name) in [("Cell Microscope Lab", "graded"), ("Light Refraction Lab", "groups")] {
      let card = try #require(model.cards.first { $0.title == title })
      for width in [1440, DeskWindow.narrowest] {
        let wall = WorkWall(desk, model.classId, card.id)
        await wall.read()
        let room = CGSize(width: width, height: 860)
        let page = PageInWindow(
          desk, showing: WorkWallSheet(wall: wall, model: model, room: room), look: look,
          size: NSSize(width: max(width - 48, 704), height: 844))
        defer { page.close() }
        try await Task.sleep(for: .seconds(3))
        try take(page.spoken.window, "wall-\(name)-\(Int(width))-\(day)")
      }
    }
  }
}
