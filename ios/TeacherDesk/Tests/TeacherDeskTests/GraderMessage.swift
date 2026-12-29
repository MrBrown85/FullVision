import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Where the Grader says what was done, with its Undo.
extension GraderTests {
  nonisolated static let messageWorks = [("rubric", "sci8a3"), ("points", "sci8q12"), ("benchmark", "made-reading")]

  /// The research rubric with every criterion twice.
  static let longRubric = """
    saveRubrics('sci8', getRubrics('sci8').map(r => r.id === 'rub_sci8_research'
      ? { ...r, criteria: [...r.criteria, ...r.criteria.map(c => ({ ...c, id: c.id + '-2', name: c.name + ' 2' }))] }
      : r))
    """
}

extension GraderInWindow {
  /// Scrolls the grading until this is at the top of the view.
  func scrollToTop(_ part: () -> NSRect?) async throws {
    let scroll = try #require(sheet?.contentView?.all(NSScrollView.self).first { $0.documentView != nil })
    let view = try #require(sheet).convertToScreen(scroll.convert(scroll.bounds, to: nil))
    let place = try #require(part())
    scroll.documentView?.scroll(NSPoint(x: 0, y: scroll.contentView.bounds.minY + view.maxY - 12 - place.maxY))
    try await settle()
  }

  /// The levels of a criterion, by its place in the rubric.
  func levels(_ at: Int) -> NSRect? {
    guard let card = grader?.shown.cards[at] else { return nil }
    return spoken.places(of: card.barLabel).dropFirst(at).first
  }

  /// A criterion with a level chosen and the keyboard on it.
  func chosen(_ at: Int, with grader: Grader) async throws -> Rules.GraderCard {
    let card = try #require(grader.shown.cards.dropFirst(at).first)
    let isChosen = { grader.shown.cards[at].levels.contains(where: \.isChosen) }
    if isChosen() { grader.focus = .card(card.rowId) } else { grader.pick(3, on: card.rowId, for: grader.shown.cell) }
    try await until { isChosen() }
    // The page scrolls to the card.
    try await Task.sleep(for: .milliseconds(400))
    return grader.shown.cards[at]
  }

  /// The message a cleared level gives, on any kind of work: on a rubric, with a comment open on its last row.
  func tell(with grader: Grader) async throws {
    if let last = grader.shown.cards.last, last.isCommentClosed {
      grader.comment(on: last)
      try await until { grader.focus == .box(.row(last.rowId, .comment)) && grader.editor != nil }
    }
    try await say(with: grader)
  }

  /// The message by itself.
  func say(with grader: Grader) async throws {
    // One that can still be taken back: the Grader puts a message with any other away.
    let other = try at(20, GraderTests.rubric).cell
    _ = try await desk.door.rules.commentLeft(other, text: "Made")
    let change = try #require(try await desk.door.lastChange(other.classId))
    grader.told = Rules.GraderTold(
      words: Rules.GraderLabels.scoreCleared, lasts: 6000, change: change)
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
