import SwiftUI
import TeacherKit

/// Assignments' lines in the Class menu. The first one comes with a divider over it.
struct AssignmentsActions: View {
  let desk: Desk

  var body: some View {
    if desk.phase == .open, desk.place == .page(.assignments), let classId = desk.classId {
      Divider()
      Link(Rules.AssignmentsLabels.newAssessment, destination: AssignmentsModel(desk, classId).newAssessment)
    }
  }
}
