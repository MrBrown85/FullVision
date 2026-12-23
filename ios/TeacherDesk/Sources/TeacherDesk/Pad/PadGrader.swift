#if !os(macOS)
import TeacherKit

/// Stands in for Grader/GradeFromGradebook.swift: the iPad has no Grader yet, so asking for it does nothing. It must
/// never set `early` or `grading`: with no Grader to close, the page would refuse every one after.
extension GradebookModel {
  func grade(_ at: ScoreAt, fromResults: Bool = false) {}
  func gradeFromTop(_ assessmentId: Door.AssessmentId, fromResults: Bool = false) {}
}
#endif
