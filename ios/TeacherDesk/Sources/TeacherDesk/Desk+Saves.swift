import TeacherKit

extension Desk {
  func heard(of save: String, isKept: Bool) {
    if isKept { lastKept = .now }
    if isKept { if lost.contains(save) { lost.remove(save) } } else { lost.insert(save) }
  }

  /// What the sync dot shows: where the saves are, and one that never reached the queue, which the data layer can't know.
  var dot: (state: Door.Saving.State, words: String)? {
    guard let saving else { return nil }
    if saving.state == .problem || lost.isEmpty { return (saving.state, saving.words) }
    return (.problem, "Some changes couldn’t be saved")
  }

  func trySavingAgain() {
    lost = []
    Task { try? await door.trySavingAgain() }
  }
}
