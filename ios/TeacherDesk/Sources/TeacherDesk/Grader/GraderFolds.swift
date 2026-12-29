import AppKit
import TeacherKit

/// What opens and folds under a criterion: its checklist, and the box for its comment.
extension Grader {
  /// Each level's words show under it.
  var hasLevelWords: Bool {
    shown.levelWords == .always || (shown.levelWords == .whenWide && width >= shown.levelWordsWidth)
  }

  func isOpen(_ card: Rules.GraderCard) -> Bool { shown.checklistsOpen != flipped.contains(card.rowId) }
  func fold(_ card: Rules.GraderCard) { flipped.formSymmetricDifference([card.rowId]) }

  func isCommenting(_ card: Rules.GraderCard) -> Bool { commenting[card.rowId] == shown.cell.studentId }

  /// Opens the comment under a criterion with the cursor after its words, or shuts it and keeps them.
  func comment(on card: Rules.GraderCard) {
    if isCommenting(card) {
      commenting[card.rowId] = nil
      return went(to: .card(card.rowId))
    }
    commenting[card.rowId] = shown.cell.studentId
    // On a row with only a line for each student, whoever's pages show.
    let line = card.own.flatMap { own in own.savesFor == nil ? own.lines.first { $0.isShown } ?? own.lines.first : nil }
    opening = .row(card.rowId, line?.card.comments.first?.which ?? .comment, line?.studentId)
  }

  /// A comment's box is on screen. It takes the keyboard if it was just opened: SwiftUI gives it to nothing sooner.
  func hasOpened(_ box: Box) {
    guard opening == box else { return }
    opening = nil
    went(to: .box(box))
    Task {
      for _ in 0..<50 where editor?.string != text(in: box) { try? await Task.sleep(for: .milliseconds(10)) }
      startAtTheEnd()
    }
  }

  /// A press in a box's edge gives it the keyboard, at the end of its words.
  func pressedBeside(_ box: Box) {
    focus = .box(box)
    Task {
      // SwiftUI gives it the keyboard in its own time.
      for _ in 0..<20 where editor?.string != text(in: box) { try? await Task.sleep(for: .milliseconds(10)) }
      if focus == .box(box) { startAtTheEnd() }
    }
  }

  /// A box that is given the keyboard has all its words selected. In a comment the next letter would then take the
  /// place of every one.
  func startAtTheEnd() {
    guard let editor, (editor.delegate as? NSTextField)?.maximumNumberOfLines != 1 else { return }
    editor.setSelectedRange(NSRange(location: editor.string.utf16.count, length: 0))
  }
}
