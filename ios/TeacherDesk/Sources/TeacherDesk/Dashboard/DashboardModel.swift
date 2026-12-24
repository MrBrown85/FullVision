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

  /// The server can be asked.
  private(set) var canLook = true

  func read() async {
    if let now = try? await desk.door.canLook(), canLook != now { canLook = now }
    guard !desk.isLocked else { return }
    // Every figure is the year so far, whatever term another page left on. Once, as the page opens: with that not done
    // nothing is drawn, or a term's figures would pass for the year's.
    if shown == nil, (try? await desk.door.showYear(classId)) == nil { return }
    guard let now = try? await desk.door.rules.readDashboard(classId), !Task.isCancelled else { return }
    if shown != now { shown = now }
  }

  /// Asks the server for the work the counts are made of.
  func look() async {
    guard !desk.isLocked else { return }
    try? await desk.door.lookForWork(classId)
  }

  /// Reads a class that didn't load.
  func tryAgain() { Task { try? await desk.door.trySavingAgain() } }

  /// The Gradebook, on all of the class. What an earlier press asked for may not have been read.
  func openGradebook() {
    desk.narrowing = nil
    desk.place = .page(.gradebook)
  }

  /// The Gradebook, on only the students and assessments that are Missing or Late: all of it when none are.
  func openMissing() {
    openGradebook()
    guard let card = shown?.missingLate, !card.students.isEmpty else { return }
    let filters = Rules.Filters(
      categories: [], competencies: [], modules: [], students: card.students, assessments: card.assessments)
    desk.narrowing = (classId, filters)
  }

  /// The cards are there, not why they can't be.
  var hasCards: Bool { shown?.problem.isEmpty == true }
  /// To Grade has a number, which opens something.
  var canGrade: Bool { [.ready, .partial, .off].contains(shown?.toGrade?.load) }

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
  func openGrader(_ start: Rules.GradingStart) async {
    guard !isOpening, grading == nil, let first = start.studentIds.first else { return }
    isOpening = true
    defer { isOpening = false }
    let place = Rules.GraderPlace(
      classId: classId, assessmentId: start.assessmentId, studentId: first, order: start.studentIds, byGroup: false,
      opened: nil)
    guard let grader = await Grader.open(place, desk) else { return }
    // The teacher may have gone on meanwhile, and the page they are on now has its own box to save.
    guard desk.place == .page(.dashboard), desk.classId == classId else { return }
    (graded, grading) = (nil, grader)
    // Quitting and signing out save the box being typed in.
    desk.finish = { [weak grader] in await grader?.finish() }
  }

  func closed(_ grader: Grader) async {
    graded = grader
    await grader.finish()
  }
}
