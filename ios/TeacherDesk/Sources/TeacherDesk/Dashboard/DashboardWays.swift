import SwiftUI
import TeacherKit

/// Where a press on the Dashboard leads. What the Mac's own pages can't open on yet is a link to today's FullVision.
extension DashboardModel {
  // MARK: This app's pages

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

  func openBulletins() { desk.place = .page(.bulletins) }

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

  // MARK: Today's FullVision

  /// Assignments, on the work to grade.
  var toGrade: URL { classId.today("/assignments", ["show": "tograde"]) }
  /// One assessment open on Assignments: its Work Wall, the groups asking on it, or a quiz's results.
  func assignment(_ id: Door.AssessmentId) -> URL { classId.today("/assignments", ["open": id.rawValue]) }
  var writeBulletin: URL { classId.today("/bulletins", ["write": "1"]) }
  func bulletin(_ id: Door.BulletinId) -> URL { classId.today("/bulletins", ["open": id.rawValue]) }
  func readers(of id: Door.BulletinId) -> URL { classId.today("/bulletins", ["seen": id.rawValue]) }
}
