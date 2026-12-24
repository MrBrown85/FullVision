import SwiftUI

/// Boxes that save as the teacher leaves them, by Tab, a press elsewhere, another page or quitting. Nothing is saved
/// unless they typed. When the saved words change under what is typed, as from another device, they take its place.
@MainActor @Observable
final class SavedBoxes<Key: Hashable> {
  private struct Typed {
    var text: String
    /// The saved words it was typed over.
    let over: String
    /// Why it was not saved.
    var problem = ""
  }

  private var typed: [Key: Typed] = [:]
  /// The last box that was refused, which takes the keyboard back.
  var refused: Key?
  @ObservationIgnored private var turn: Task<Void, Never>?
  /// Saves what is typed in a box, reads the page again, and says what was wrong: '' for nothing. When it fails, the
  /// words stay in the box.
  @ObservationIgnored var save: @MainActor (Key, String) async throws -> String = { _, _ in "" }

  func text(in box: Key, saved: String) -> String { now(box, saved)?.text ?? saved }
  func problem(in box: Key, saved: String) -> String { now(box, saved)?.problem ?? "" }

  private func now(_ box: Key, _ saved: String) -> Typed? { typed[box].flatMap { $0.over == saved ? $0 : nil } }

  func binding(to box: Key, saved: String) -> Binding<String> {
    Binding {
      self.text(in: box, saved: saved)
    } set: {
      guard $0 != self.text(in: box, saved: saved) else { return }
      self.typed[box] = Typed(text: $0, over: saved, problem: self.problem(in: box, saved: saved))
    }
  }

  /// The saved words go back in the box.
  func putBack(_ box: Key) { typed[box] = nil }

  func leave(_ box: Key) {
    guard let left = typed[box] else { return }
    guard left.text != left.over else { return typed[box] = nil }
    refused = nil
    let last = turn
    turn = Task {
      await last?.value
      guard let problem = try? await save(box, left.text) else { return }
      // Something else has been typed in it since.
      guard typed[box]?.text == left.text else { return }
      if problem.isEmpty { typed[box] = nil } else { typed[box]?.problem = problem }
      refused = problem.isEmpty ? nil : box
    }
  }

  /// Saves whatever is still in a box, and waits for it.
  func finish() async {
    for box in Array(typed.keys) { leave(box) }
    await turn?.value
  }
}
