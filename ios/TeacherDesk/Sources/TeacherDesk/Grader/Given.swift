import Foundation
import TeacherKit

/// A level pressed and not saved yet. It shows on its row at once, and nothing else on the page changes for it: no grade is
/// worked out here. The page read once it is saved, or refused, takes its place.
struct Given: Equatable {
  let id = UUID()
  let level: Double
  let row: Door.RowId
  let cell: Door.Cell

  /// The page with it on, or off when it was on already, as saving it does (features/grader/model/act.ts, `levelPicked`).
  func on(_ page: Rules.GraderShown) -> Rules.GraderShown {
    var cards = page.cards
    guard let at = cards.firstIndex(where: { $0.rowId == row }) else { return page }
    if let line = cards[at].own?.lines.firstIndex(where: { $0.studentId == cell.studentId }) {
      cards[at].own?.lines[line].card.pick(level)
    } else if page.cell == cell {
      cards[at].pick(level)
    }
    return page.with(cards)
  }
}

extension Rules.GraderCard {
  fileprivate mutating func pick(_ level: Double) {
    for at in levels.indices { levels[at].isChosen = levels[at].key == level && !levels[at].isChosen }
  }
}
