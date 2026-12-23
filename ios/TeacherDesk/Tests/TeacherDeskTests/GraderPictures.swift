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
      try #require(page.sheet).beKey()
      try await Task.sleep(for: .milliseconds(500))
      try take(try #require(page.sheet), "grader-\(name)-\(look == .aqua ? "light" : "dark")")
      page.grader?.close()
      try await until { page.sheet == nil }
    }
  }
}

extension NSWindow {
  /// Draws as it does when the teacher is in it, though no window of a test's ever is: buttons that are on are blue.
  fileprivate func beKey() {
    let yes: @convention(block) (NSWindow) -> Bool = { _ in true }
    for state in [#selector(getter: isKeyWindow), #selector(getter: isMainWindow), Selector(("hasKeyAppearance"))] {
      class_replaceMethod(type(of: self), state, imp_implementationWithBlock(yes), "B@:")
    }
    becomeKey()
  }
}
