import Foundation
import Observation
import TeacherKit

/// An observation deleted a moment ago, on the Profile or in Observe: off every screen at once, with Undo for six
/// seconds, or until the app leaves the screen, so closing the app loses none.
@MainActor @Observable
final class ObservationUndo {
  private(set) var deleted: Door.Copy?
  @ObservationIgnored private var waiting: Task<Void, Never>?

  /// False when it can't be deleted from here.
  @discardableResult
  func delete(_ note: Rules.NoteCard, _ teacher: Teacher) async -> Bool {
    guard let classId = teacher.openClass else { return false }
    waiting?.cancel()
    try? await teacher.door.deleteObservation(
      Door.Copy(classId: classId, studentId: note.studentId, id: note.id, isForAll: nil))
    deleted = (try? await teacher.door.readDeletedObservation()) ?? nil
    // It holds both until then: the screen may be gone first.
    waiting = Task {
      try? await Task.sleep(for: .seconds(6))
      if !Task.isCancelled { await end(teacher) }
    }
    return deleted != nil
  }

  func undo(_ teacher: Teacher) async {
    waiting?.cancel()
    guard deleted != nil else { return }
    deleted = nil
    try? await teacher.door.undoDelete()
  }

  /// The delete stands from here on.
  func end(_ teacher: Teacher) async {
    waiting?.cancel()
    guard deleted != nil else { return }
    deleted = nil
    try? await teacher.door.deleteForGood()
  }
}
