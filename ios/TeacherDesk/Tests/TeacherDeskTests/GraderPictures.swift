import AppKit
import Foundation
import Testing

@testable import TeacherDesk
@testable import TeacherKit

extension GradebookPictures {
  /// The Grader on each kind of work, by day and by night: one at a time, as the keyboard is in one window only.
  @Test(.enabled(if: folder != nil), .serialized, arguments: [NSAppearance.Name.aqua, .darkAqua])
  func takesTheGrader(_ look: NSAppearance.Name) async throws {
    let page = try await GraderInWindow(try OneMac(), setUp: GraderTests.benchmark)
    defer { page.close() }
    page.window.appearance = NSAppearance(named: look)
    let works = [
      ("standard", "sci8a3"), ("advanced", "sci8a19"), ("single", "sci8a18"), ("competencies", "sci8a2"),
      ("points", "sci8q12"), ("complete", "sci8a13"),
    ]
    let rows = page.grid.shown.sheet.rows
    let pair = try #require(rows.firstIndex { $0.student.id.rawValue == "st17" })
    let missing = try #require(try rows.indices.first { try page.at($0, "sci8a4").cell.studentId.rawValue == "st6" })
    let others = [
      ("missing", "sci8a4", missing), ("nothing", "sci8a21", 0), ("group", "sci8a21", pair),
      ("benchmark", "made-reading", 0),
    ]
    for (name, work, row) in works.map({ ($0, $1, 0) }) + others {
      try await page.open(row, work)
      try #require(page.sheet).beKey()
      try await Task.sleep(for: .milliseconds(500))
      if name == "standard" {
        page.grader?.focus = .box(.comment)
        try await page.settle()
        try page.press("Enter", "a", "Enter", "b", "Enter", "c")
        try await page.settle()
        try take(try #require(page.sheet), "grader-comment-\(look == .aqua ? "light" : "dark")")
        page.grader?.focus = page.grader?.shown.cards.first.map { .card($0.rowId) }
        try await page.settle()
      }
      try take(try #require(page.sheet), "grader-\(name)-\(look == .aqua ? "light" : "dark")")
      page.grader?.close()
      try await until { page.sheet == nil }
    }
  }

  /// A rubric's own six levels, in the smallest window.
  @Test(.enabled(if: folder != nil)) func takesSixLevels() async throws {
    let page = try await GraderInWindow(try OneMac(), setUp: GraderTests.sixLevels, width: 800, height: 600)
    defer { page.close() }
    try await page.open(0, GraderTests.rubric)
    try await Task.sleep(for: .milliseconds(500))
    try take(try #require(page.sheet), "grader-six-levels")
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
