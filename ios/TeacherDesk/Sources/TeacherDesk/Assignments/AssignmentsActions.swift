import SwiftUI
import TeacherKit

/// Assignments' lines in the Class menu. The first one comes with a divider over it.
struct AssignmentsActions: View {
  let desk: Desk
  @FocusedValue(\.newAssessment) private var new

  var body: some View {
    if let new {
      Divider()
      Link(Rules.AssignmentsLabels.newAssessment, destination: new)
    }
  }
}

extension FocusedValues {
  /// Where the class on screen has its New Assessment, while Assignments is open and may make one.
  @Entry var newAssessment: URL?
}
