import FullVisionKit
import SwiftUI

/// The Grade tab (teacher-mobile/tab-grade.ts): the assessment list. Stage 2 fills this folder.
struct GradeView: View {
  var body: some View { NotBuilt(name: "Grade", stage: 2) }
}

/// The grader on one assessment, at `student` when one is named. Students opens it from a piece of work.
struct GraderView: View {
  let assessment: String
  var student: String?

  var body: some View { NotBuilt(name: "The Grader", stage: 2) }
}

/// Stage 2's part of Settings: App Icon Count.
struct GradeSettings: View {
  var body: some View { EmptyView() }
}
