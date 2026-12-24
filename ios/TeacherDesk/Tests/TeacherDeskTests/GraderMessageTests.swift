import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Where the Grader says what was done, with its Undo.
extension GraderTests {
  static let messageWorks = [("rubric", rubric), ("points", points), ("benchmark", "made-reading")]

  @Test("The message covers no box a teacher types in, nor Return", arguments: messageWorks)
  func saysItClearOfTheBoxes(_ kind: String, _ work: String) async throws {
    let page = try await GraderInWindow(mac, setUp: Self.benchmark, width: 800, height: 600)
    defer { page.close() }
    let grader = try await page.open(0, work)
    try await page.tell(with: grader)
    let sheet = try #require(page.sheet)
    let message = try #require(page.message)
    let boxes = try #require(sheet.contentView).all(NSTextField.self).filter(\.isEditable).map {
      sheet.convertToScreen($0.convert($0.bounds, to: nil))
    }
    #expect(boxes.count >= 2)
    for box in boxes { #expect(!box.intersects(message), "\(kind): \(box) \(message)") }
    let button = page.spoken.places[Rules.GraderLabels.returnOne]
    #expect((button == nil) == (kind == "benchmark") && button?.intersects(message) != true)
  }
}

extension GraderInWindow {
  /// The message a cleared level gives, on any kind of work: on a rubric, with a comment open on its last row.
  func tell(with grader: Grader) async throws {
    if let last = grader.shown.cards.last, last.isCommentClosed {
      grader.comment(on: last)
      try await until { grader.focus == .box(.row(last.rowId, .comment)) && grader.editor != nil }
    }
    grader.told = Rules.GraderTold(
      words: Rules.GraderLabels.scoreCleared, lasts: 6000, change: Door.ChangeId(rawValue: "made"))
    try await settle()
    try await until { message != nil }
  }

  /// The message, edges and all.
  var message: NSRect? {
    let places = spoken.places
    guard let words = places[Rules.GraderLabels.scoreCleared], let undo = places[Shared.undo] else { return nil }
    return words.union(undo).insetBy(dx: -20, dy: -10)
  }
}
