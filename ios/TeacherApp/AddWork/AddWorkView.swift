import FullVisionKit
import SwiftUI

/// Add Work (teacher-mobile/add-work.ts, split-scan.ts; teacher/add-work-class.ts) on one assessment: for one student,
/// or the class when none is named. A sheet that Students and Grade open.
struct AddWorkView: View {
  let assessment: String
  var student: String?
  /// From a not-in card: Save and Next goes on through the students with nothing in.
  var walks = false
  /// Files shared into FullVision for this assessment (SharedWork.swift).
  var shared: [Data] = []
  @Environment(Teacher.self) private var teacher
  @Environment(\.dismiss) private var dismiss
  @State private var path = NavigationPath()
  @State private var work: AddWork?
  /// The students to grade once their work is in.
  @State private var grading: [String] = []

  var body: some View {
    NavigationStack(path: $path) {
      if let first = grading.first {
        GraderView(assessment: assessment, student: first)
          .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
      } else if let student {
        OneStudentView(assessment: assessment, start: student, walks: walks) { grading = [$0] }
      } else if let work {
        ClassWorkView(work: work, assessment: assessment, path: $path) { students in
          path = NavigationPath()
          grading = students
        }
      }
    }
    .task {
      guard student == nil, work == nil else { return }
      let opened = AddWork(teacher: teacher, assessment: assessment, shared: shared)
      work = opened
      await opened.open()
    }
    .task(id: teacher.version) { await work?.look() }
  }
}
