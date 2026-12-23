import Foundation
import Observation
import SwiftUI
import TeacherKit

/// One class's Dashboard as it is on screen. Every number and word is the page rules' (features/dashboard/model), read
/// in one answer. Another class has a model of its own, so nothing of this one can stand beside it.
@MainActor @Observable
final class DashboardModel {
  let desk: Desk
  let classId: Door.ClassId
  /// Nil until the class has loaded: before that it would say there is nothing in it.
  private(set) var shown: Rules.Dashboard?
  /// The Grader, while it is open.
  var grading: Grader?
  /// The one that has closed, for what it still has to say: a score typed and refused as it closed.
  private(set) var graded: Grader?
  @ObservationIgnored private var isOpening = false

  init(_ desk: Desk, _ classId: Door.ClassId) { (self.desk, self.classId) = (desk, classId) }

  func read() async {
    guard !desk.isLocked else { return }
    if shown == nil { await showYear() }
    guard let now = try? await desk.door.rules.readDashboard(classId), !Task.isCancelled else { return }
    if shown != now { shown = now }
  }

  /// Every figure is the year so far, whatever term another page left on. Once, as the page opens.
  private func showYear() async {
    guard (try? await desk.door.readTermShown(classId)) ?? nil != nil else { return }
    try? await desk.door.showTerm(classId, term: nil)
  }

  /// Asks the server for the work the counts are made of.
  func look() async {
    guard !desk.isLocked else { return }
    try? await desk.door.lookForWork(classId)
  }

  /// The Gradebook, on only the students and assessments that are Missing or Late: all of it when none are.
  func openMissing() {
    if let card = shown?.missingLate, !card.students.isEmpty {
      let filters = Rules.Filters(
        categories: [], competencies: [], modules: [], students: card.students, assessments: card.assessments)
      desk.narrowing = (classId, filters)
    }
    desk.place = .page(.gradebook)
  }

  /// The cards are there, not why they can't be.
  var hasCards: Bool { shown?.problem.isEmpty == true }
  /// To Grade has a number, which opens something.
  var canGrade: Bool { [.ready, .partial].contains(shown?.toGrade?.load) }

  /// Opens the Grader on the first of the work waiting, or today's Assignments when there is none to start on.
  func grade(_ open: OpenURLAction) {
    if let start = shown?.toGrade?.start {
      Task { await openGrader(start) }
    } else {
      let asks = [URLQueryItem(name: "course", value: classId.rawValue), URLQueryItem(name: "show", value: "tograde")]
      open(Today.at("/assignments", asks))
    }
  }

  /// The second click of a double can come before the Grader is up.
  private func openGrader(_ start: Rules.GradingStart) async {
    guard !isOpening, grading == nil, let first = start.studentIds.first else { return }
    isOpening = true
    defer { isOpening = false }
    let place = Rules.GraderPlace(
      classId: classId, assessmentId: start.assessmentId, studentId: first, order: start.studentIds, byGroup: false,
      opened: nil)
    guard let grader = await Grader.open(place, desk) else { return }
    (graded, grading) = (nil, grader)
    // Quitting and signing out save the box being typed in.
    desk.finish = { [weak grader] in await grader?.finish() }
  }

  func closed(_ grader: Grader) async {
    graded = grader
    await grader.finish()
  }
}
