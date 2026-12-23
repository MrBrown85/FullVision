import AppKit
import Foundation
import Testing

@testable import TeacherDesk
@testable import TeacherKit

extension GradebookPictures {
  /// The Grader on each kind of work, by day and by night.
  @Test(.enabled(if: folder != nil), arguments: [NSAppearance.Name.aqua, .darkAqua])
  func takesTheGrader(_ look: NSAppearance.Name) async throws {
    let page = try await GraderInWindow(try OneMac())
    defer { page.close() }
    page.window.appearance = NSAppearance(named: look)
    let works = [
      ("standard", "sci8a3"), ("advanced", "sci8a19"), ("single", "sci8a18"), ("competencies", "sci8a2"),
      ("points", "sci8q12"), ("complete", "sci8a13"),
    ]
    for (name, work) in works {
      try await page.open(0, work)
      try await Task.sleep(for: .milliseconds(500))
      try take(try #require(page.sheet), "grader-\(name)-\(look.rawValue)")
      page.grader?.close()
      try await until { page.sheet == nil }
    }
  }
}
