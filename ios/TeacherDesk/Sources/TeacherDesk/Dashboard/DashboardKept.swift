import Observation
import TeacherKit

/// What the Dashboard holds on to for longer than one class's page is on screen (docs/plans/dashboard-parity.md, "What It
/// Remembers").
@MainActor @Observable
final class DashboardKept {
  /// Who the students' part shows, and in what order.
  struct Picks: Equatable {
    var search = ""
    var isFlaggedOnly = false
    var sort = "last-asc"  // model/order.ts, `FIRST_SORT`
  }

  /// What the page last showed, so coming back to it shows it all at once. It is read again as it opens.
  struct Last {
    let classId: Door.ClassId
    var cards: Rules.Dashboard?
    var row: Rules.MiddleRow?
    var competencies: Rules.CompetenciesTile?
    var students: StudentsModel.Shown?
  }
  @ObservationIgnored private var last: Last?

  func last(in classId: Door.ClassId) -> Last? { last?.classId == classId ? last : nil }

  func keep(in classId: Door.ClassId, _ change: (inout Last) -> Void) {
    var now = last(in: classId) ?? Last(classId: classId)
    change(&now)
    last = now
  }

  /// It holds as the class changes, and starts afresh on each visit.
  var picks = Picks()
  /// The stack spread open, and the lists of what has no work that are unfolded, until another class is shown.
  private var openIn: (classId: Door.ClassId, stack: Door.AssessmentId)?
  private var unfoldedIn: (classId: Door.ClassId, names: Set<String>)?
  /// The question whose class is on its way: the Grader opens on it once the class is here.
  @ObservationIgnored var answering: Rules.StudentQuestion?

  func stack(in classId: Door.ClassId) -> Door.AssessmentId? { openIn?.classId == classId ? openIn?.stack : nil }

  func open(_ stack: Door.AssessmentId?, in classId: Door.ClassId) { openIn = stack.map { (classId, $0) } }

  func isUnfolded(_ name: String, in classId: Door.ClassId) -> Bool {
    unfoldedIn?.classId == classId && unfoldedIn?.names.contains(name) == true
  }

  func fold(_ name: String, in classId: Door.ClassId) {
    let names = unfoldedIn?.classId == classId ? unfoldedIn?.names ?? [] : []
    unfoldedIn = (classId, names.symmetricDifference([name]))
  }
}
