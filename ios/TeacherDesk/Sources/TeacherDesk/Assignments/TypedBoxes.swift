import Foundation
import Observation
import TeacherKit

/// A box in an open card: whose, and what is typed in it.
struct CardBox: Hashable {
  enum What: Hashable {
    /// Named in a refusal: "Maya L."
    case score(called: String)
    case comment
    case row(Door.RowId, Door.RowComment)
    case number(Door.WindowKey, Door.ReadingField)
  }
  let cell: Door.Cell
  let what: What
}

/// Boxes that save as the teacher leaves them, and some while typing rests. What is typed stays in its box until it is
/// saved and read again, so no letter typed meanwhile is lost, and it goes to whom it was typed for.
@MainActor @Observable
final class TypedBoxes<Key: Hashable> {
  private struct Typed {
    var text: String
    /// What is saved, or on its way. Only other words are saved.
    var was: String
  }

  private var typed: [Key: Typed] = [:]
  @ObservationIgnored private var resting: [Key: Task<Void, Never>] = [:]
  @ObservationIgnored private var turn: Task<Void, Never>?
  /// Saves what is typed in a box, and reads the page again. What it can't save stays in the box, to go with the next try.
  @ObservationIgnored var save: @MainActor (Key, String) async throws -> Void = { _, _ in }

  func text(in box: Key, saved: String) -> String { typed[box]?.text ?? saved }
  func isTyped(_ box: Key) -> Bool { typed[box] != nil }

  /// `rests`: it saves too once typing has rested so long.
  func type(_ text: String, in box: Key, saved: String, rests: Duration? = nil) {
    guard text != self.text(in: box, saved: saved) else { return }
    typed[box] = Typed(text: text, was: typed[box]?.was ?? saved)
    resting[box]?.cancel()
    guard let rests else { return }
    resting[box] = Task { [weak self] in
      try? await Task.sleep(for: rests)
      if !Task.isCancelled { self?.keep(box) }
    }
  }

  /// The saved words go back in the box.
  func putBack(_ box: Key) {
    resting[box]?.cancel()
    typed[box] = nil
  }

  /// Saves it, and lets go of what was typed once the page shows what was saved.
  func leave(_ box: Key) {
    resting[box]?.cancel()
    guard typed[box] != nil else { return }
    keep(box)
    inTurn { [self] in if let left = typed[box], left.text == left.was { typed[box] = nil } }
  }

  /// Saves every box but the one the keyboard is in now. Return pressed right behind the last letter can move the keyboard
  /// on before the box has said what was typed, and the box it left is then not the one that is known to be left.
  func leaveAll(but here: Key?) {
    for box in typed.keys.filter({ $0 != here }) { leave(box) }
  }

  private func keep(_ box: Key) {
    guard let left = typed[box], left.text != left.was else { return }
    typed[box]?.was = left.text
    inTurn { [self] in
      do { try await save(box, left.text) } catch { if typed[box]?.was == left.text { typed[box]?.was = left.was } }
    }
  }

  private func inTurn(_ work: @escaping @MainActor () async -> Void) {
    let last = turn
    turn = Task {
      await last?.value
      await work()
    }
  }

  /// Saves whatever is still in a box, and waits for it.
  func finish() async {
    for box in Array(typed.keys) { leave(box) }
    await turn?.value
  }
}
