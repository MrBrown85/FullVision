import TeacherKit

/// Add Work for the Class holds files that are nowhere else, so leaving it asks first, however it is left.
extension Desk {
  /// Where the teacher is now is next. Add Work opens over the page it was opened from.
  func go(to next: Place, fromWall: Bool = false) {
    guard next != placed else { return }
    Task {
      guard await mayLeaveWork() else { return }
      let from = placed
      if case .addWork(let id) = next, let classId {
        work = AddWorkModel(self, classId, id, from: from, isFromWall: fromWall)
      }
      placed = next
    }
  }

  /// Whether Add Work, if it is open, may be left. It is closed when it may: all of it, before the page changes, so
  /// nothing still counts as unsaved.
  func mayLeaveWork() async -> Bool {
    guard let work else { return true }
    guard await work.mayLeave() else { return false }
    closeWork()
    await closingWork?.value
    return true
  }

  /// The next one opens once this has closed (`closingWork`), or the late close would empty it.
  func closeWork() {
    if let work { closingWork = work.close() }
    work = nil
  }

  /// Back to the page underneath, drawn again. Assignments opens on the card it was opened from, with its Work
  /// Wall open if that is where Add Work was.
  func backFromWork() {
    guard let left = work else { return }
    Task {
      guard await mayLeaveWork() else { return }
      if left.from == .page(.assignments) {
        openWork(
          WorkLink(classId: left.classId, open: left.assessmentId, wall: left.isFromWall ? .afterAddWork : nil))
      } else {
        place = left.from
      }
    }
  }
}
