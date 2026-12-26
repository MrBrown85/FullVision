import SwiftUI
import TeacherKit

/// Assignments' lines in the Class menu. The first one comes with a divider over it.
struct AssignmentsActions: View {
  let desk: Desk

  var body: some View {
    Divider()
    Button("\(Rules.AssignmentsLabels.makeAssessment)…") { desk.makeAssessment() }
      .disabled(desk.phase != .open || desk.classId == nil || desk.isLocked)
  }
}
