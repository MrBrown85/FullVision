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

    /// But for what has changed in the class since.
    func isSame(as other: Asked) -> Bool {
      (search, isFlaggedOnly, sort) == (other.search, other.isFlaggedOnly, other.sort)
    }
  }

  /// All of it, as it was last on screen, and what it was asked for.
  struct Shown {
    let asked: Asked
    let bar: Rules.StudentsBar
    let shownAs: Door.StudentsAs
    let cards: Rules.StudentCards?
    let grid: Rules.StudentsGrid?
  }

  let page: DashboardModel
  private(set) var bar: Rules.StudentsBar?
  private(set) var shownAs = Door.StudentsAs.cards
  /// The one that is on screen. Nil for the other.
  private(set) var cards: Rules.StudentCards?
  private(set) var grid: Rules.StudentsGrid?

  init(_ page: DashboardModel) {
    self.page = page
    guard let last = page.desk.dashboard.last(in: page.classId)?.students, last.asked.isSame(as: asked) else { return }
    (bar, shownAs, cards, grid) = (last.bar, last.shownAs, last.cards, last.grid)
  }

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
    // A visit starts with no search and everyone shown, so only that is worth keeping.
    if asked.isSame(as: Asked(version: 0, search: "", isFlaggedOnly: false, sort: DashboardKept.Picks().sort)) {
      desk.dashboard.keep(in: classId) {
        $0.students = Shown(asked: asked, bar: bar, shownAs: shownAs, cards: cards, grid: grid)
      }
    }
    page.has(.students)
  }

  /// Kept with the teacher's own settings, on every computer.
  func show(as shown: Door.StudentsAs) { Task { [door = desk.door] in try? await door.keepStudentsAs(shown) } }

  /// A press on a heading. The Sort menu follows it.
  func press(_ heading: Rules.GridHeading) {
    let (kept, rules) = (desk.dashboard, desk.door.rules)
    Task {
      if let sort = try? await rules.pressHeading(kept.picks.sort, heading: heading.id) { kept.picks.sort = sort }
    }
  }
}
