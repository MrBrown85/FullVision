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
      if name == "standard" { try await takeTheReturn(page, look == .aqua ? "light" : "dark") }
      page.grader?.close()
      try await until { page.sheet == nil }
    }
  }

  /// A draft with one comment shut and one open, and the same grade returned.
  private func takeTheReturn(_ page: GraderInWindow, _ look: String) async throws {
    let grader = try #require(page.grader)
    let (first, second) = (grader.shown.cards[0], grader.shown.cards[1])
    grader.comment(on: first)
    try await until { grader.focus == .box(.row(first.rowId, .comment)) && grader.editor != nil }
    for letter in "Label each part, so someone else could build it." { try page.press(String(letter)) }
    try await until { grader.text(in: .row(first.rowId, .comment)).hasSuffix("it.") }
    grader.comment(on: first)
    grader.comment(on: second)
    try await page.settle()
    try await until { grader.shown.returning?.mark.isEmpty == false }
    try await page.settle()
    try take(try #require(page.sheet), "grader-draft-\(look)")
    grader.give(.return, on: grader.place)
    try await until { grader.shown.returning?.mark.isEmpty == true }
    try await page.settle()
    try take(try #require(page.sheet), "grader-returned-\(look)")
  }

  /// A rubric's own six levels, in the smallest window.
  @Test(.enabled(if: folder != nil)) func takesSixLevels() async throws {
    let page = try await GraderInWindow(try OneMac(), setUp: GraderTests.sixLevels, width: 800, height: 600)
    defer { page.close() }
    let grader = try await page.open(0, GraderTests.rubric)
    // A draft, whose foot has the most to say.
    try page.press("1")
    try await until { grader.shown.returning?.mark.isEmpty == false }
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
