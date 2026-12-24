import SwiftUI
import TeacherKit

/// Where a press on the Dashboard leads.
extension DashboardModel {
  /// The Gradebook, on all of the class. What an earlier press asked for may not have been read.
  func openGradebook() {
    desk.narrowing = nil
    desk.place = .page(.gradebook)
  }

  /// The Gradebook, on only the students and assessments that are Missing or Late: all of it when none are.
  func openMissing() {
    guard let card = shown?.missingLate, !card.students.isEmpty else { return openGradebook() }
    openGradebook(students: card.students, assessments: card.assessments)
  }

  /// The Gradebook on one competency's assessments, and on these students when there are any.
  func openGradebook(on competency: Door.CompetencyId, students: [Door.StudentId] = []) {
    openGradebook(competencies: [competency], students: students)
  }

  private func openGradebook(
    competencies: [Door.CompetencyId] = [], students: [Door.StudentId], assessments: [Door.AssessmentId] = []
  ) {
    let filters = Rules.Filters(
      categories: [], competencies: competencies, modules: [], students: students, assessments: assessments)
    desk.narrowing = (classId, filters)
    desk.place = .page(.gradebook)
  }

  func openSettings(_ tab: String, of other: Door.ClassId? = nil) {
    desk.place = .classSettings(other ?? classId, tab: tab)
  }

  func openWriteComments() { (desk.isPrintingReports, desk.place) = (false, .page(.reporting)) }

  func openAssignments() { desk.place = .page(.assignments) }

  /// Bulletins: to write one, or at one, or at who has seen it.
  func openBulletins(_ asked: BulletinAsked? = nil) { desk.openBulletins(asked) }

  /// A student's page: on the tab last looked at, or on this one, which then is the last.
  func openStudent(_ id: Door.StudentId, tab: Rules.StudentTabId? = nil) {
    Task {
      if let tab { try? await desk.door.keepLastTab(tab.rawValue) }
      desk.place = .student(id)
    }
  }

  /// Opening the class keeps its photos. An archived one opens in Class Settings.
  func open(_ line: Rules.PhotosLine) {
    if line.isArchived {
      openSettings("details", of: line.classId)
    } else {
      Task { await desk.openClass(line.classId) }
    }
  }

  /// Add Work for the Class on one assessment, with the files that were dropped.
  func addWork(to assessmentId: Door.AssessmentId, files: [URL]) {
    (desk.filesForWork, desk.place) = (files, .addWork(assessmentId))
  }

  /// Assignments, on the work to grade.
  func openToGrade() { desk.openWork(WorkLink(classId: classId, show: .toGrade)) }

  /// A quiz's answers, to grade.
  func openQuiz(_ id: Door.AssessmentId) { desk.openQuiz(QuizLink(classId: classId, id: id)) }

  /// The groups asking to work together on one assessment.
  func openAsking(_ id: Door.AssessmentId) { desk.openWork(WorkLink(classId: classId, open: id, isAsking: true)) }

  /// Its Work Wall, over Assignments.
  func openWall(_ id: Door.AssessmentId) { desk.openWork(WorkLink(classId: classId, open: id, wall: .opened)) }

  /// One assessment on Assignments: its work.
  func openAssignment(_ id: Door.AssessmentId) { desk.openWork(WorkLink(classId: classId, open: id)) }
}
