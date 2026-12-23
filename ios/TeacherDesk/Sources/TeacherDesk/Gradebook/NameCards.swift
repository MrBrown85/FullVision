#if os(macOS)
import TeacherKit

/// A name in the grid.
struct NamedRow: Equatable {
  let row: Int
  let id: Door.StudentId
  let name: String
}

/// What the card on a name says, and whose it is.
struct NameSaid {
  let name: NamedRow
  let card: Rules.NameCardShown
}

/// The card on a student's name: after the pointer has rested on it, or at once when a key chooses it
/// (web/useNameCard.ts).
final class NameCards: HoverCard<NamedRow, NameSaid> {
  /// A key is moving through the grid: a name it lands on shows its card. A click that chooses a name shows none.
  var byKey = false

  /// A row that gets another student under a still pointer opens nothing.
  override func rest(on name: NamedRow?) {
    if name?.row != resting?.row { super.rest(on: name) }
  }

  /// Another cell is chosen: the card goes. A name a key chose shows its own at once.
  func chose(_ name: NamedRow?) {
    close()
    if byKey, let name { open(name) }
  }

  /// The sheet changed under the card: it says what is true now, or goes if its student has left that row.
  func changed(_ at: (Int) -> NamedRow?) {
    guard let name = shown?.name else { return }
    if at(name.row) == name { open(name) } else { close() }
  }
}
#endif
