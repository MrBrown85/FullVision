import Observation
import TeacherKit

/// The Dashboard's students as they are on screen. Who there is, in what order, and every word are the page rules'
/// (features/dashboard/model/students.ts and grid.ts).
@MainActor @Observable
final class StudentsModel {
  struct Asked: Hashable {
    let version: Int
    let search: String
    let isFlaggedOnly: Bool
    let sort: String
  }

  let page: DashboardModel
  private(set) var bar: Rules.StudentsBar?
  private(set) var shownAs = Rules.StudentsAs.cards
  /// The one that is on screen. Nil for the other.
  private(set) var cards: Rules.StudentCards?
  private(set) var grid: Rules.StudentsGrid?

  init(_ page: DashboardModel) { self.page = page }

  private var desk: Desk { page.desk }

  /// Nobody fits the search.
  var hasNone: Bool { shownAs == .grid ? grid?.rows.isEmpty == true : cards?.cards.isEmpty == true }

  var asked: Asked {
    let picks = desk.dashboard.picks
    return Asked(
      version: desk.version, search: picks.search, isFlaggedOnly: picks.isFlaggedOnly, sort: picks.sort)
  }

  func read() async {
    guard !desk.isLocked else { return }
    let (door, rules, classId, asked) = (desk.door, desk.door.rules, page.classId, asked)
    let show = asked.isFlaggedOnly ? "flagged" : "all"
    guard let shownAs = try? await door.readStudentsAs(),
      let bar = try? await rules.readStudentsBar(classId, sort: asked.sort)
    else { return }
    let (cards, grid): (Rules.StudentCards?, Rules.StudentsGrid?)
    if shownAs == .grid {
      cards = nil
      grid = try? await rules.readStudentsGrid(classId, search: asked.search, show: show, sort: asked.sort)
    } else {
      cards = try? await rules.readStudentCards(classId, search: asked.search, show: show, sort: asked.sort)
      grid = nil
    }
    guard !Task.isCancelled, cards != nil || grid != nil else { return }
    if self.bar != bar { self.bar = bar }
    if self.shownAs != shownAs { self.shownAs = shownAs }
    if self.cards != cards { self.cards = cards }
    if self.grid != grid { self.grid = grid }
  }

  /// Kept with the teacher's own settings, on every computer.
  func show(as shown: Rules.StudentsAs) { Task { [door = desk.door] in try? await door.keepStudentsAs(shown) } }

  /// A press on a heading. The Sort menu follows it.
  func press(_ heading: Rules.GridHeading) {
    let (kept, rules) = (desk.dashboard, desk.door.rules)
    Task {
      if let sort = try? await rules.pressHeading(kept.picks.sort, heading: heading.id) { kept.picks.sort = sort }
    }
  }
}
