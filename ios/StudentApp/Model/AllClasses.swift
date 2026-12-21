import Foundation

/// All Classes (Colin, Dec 21), like Mail's All Inboxes: every class's work still to hand in in one list, most urgent
/// first, then work that came back, new bulletins and reflections, each saying its class. Read from what each class
/// keeps for the widgets (Glance), so it has titles and dates only: never a grade or a result.
struct AllClasses: Equatable {
  struct Row: Identifiable, Equatable {
    let item: Glance.Item
    let course: String
    var id: String { item.enrollment + "/" + item.id }
  }

  struct Group: Identifiable, Equatable {
    let title: String
    let rows: [Row]
    var id: String { title }
  }

  struct Back: Identifiable, Equatable {
    let piece: Glance.Back
    let course: String
    var id: String { piece.enrollment + "/" + piece.id }
  }

  struct News: Identifiable, Equatable {
    let news: Glance.News
    let enrollment: String
    let course: String
    var id: String { enrollment + "/" + news.id }
  }

  struct Reflecting: Identifiable, Equatable {
    let reflect: Glance.Reflect
    let enrollment: String
    let course: String
    var id: String { enrollment }
  }

  let groups: [Group]
  let back: [Back]
  let news: [News]
  let reflect: [Reflecting]
  /// How much is due on each of the seven days from today, for the week along the top.
  let week: [(day: Date, count: Int)]

  static func == (a: AllClasses, b: AllClasses) -> Bool {
    a.groups == b.groups && a.back == b.back && a.news == b.news && a.reflect == b.reflect
      && a.week.map(\.count) == b.week.map(\.count)
  }

  var isEmpty: Bool { groups.isEmpty && back.isEmpty && news.isEmpty && reflect.isEmpty }

  /// `classes`: the enrollments the student has now, so a card given back leaves the list. `day`: one day of the week
  /// picked, or nil for everything.
  init(_ glances: [Glance], classes: [String], today: Date, day: Date? = nil, calendar: Calendar = .current) {
    let kept = glances.filter { classes.contains($0.enrollment) }
      .sorted { (classes.firstIndex(of: $0.enrollment) ?? 0) < (classes.firstIndex(of: $1.enrollment) ?? 0) }
    let start = calendar.startOfDay(for: today)
    let dayOf: (Date?) -> Int? = { date in
      date.flatMap { calendar.dateComponents([.day], from: start, to: calendar.startOfDay(for: $0)).day }
    }
    var rows = Glance.sorted(kept.flatMap(\.items)).map { item in
      Row(item: item, course: kept.first { $0.enrollment == item.enrollment }?.course ?? "")
    }
    if let day, let picked = dayOf(day) {
      rows = rows.filter { $0.item.kind != .missing && dayOf($0.item.due) == picked }
    }
    let order = [
      "Missing", "Not Handed In Yet", "To Revise", "Due Today", "Due Tomorrow", "This Week", "Later", "No Due Date",
    ]
    let titled = Dictionary(grouping: rows) { row -> String in
      switch row.item.kind {
      case .missing: return "Missing"
      case .revise: return "To Revise"
      case .due:
        switch dayOf(row.item.due) {
        case nil: return "No Due Date"
        case .some(..<0): return "Not Handed In Yet"
        case 0: return "Due Today"
        case 1: return "Due Tomorrow"
        case .some(2..<7): return "This Week"
        default: return "Later"
        }
      }
    }
    groups = order.compactMap { title in titled[title].map { Group(title: title, rows: $0) } }
    let whole = day == nil
    back =
      whole ? kept.flatMap { glance in (glance.back ?? []).map { Back(piece: $0, course: glance.course) } } : []
    news =
      whole
      ? kept.compactMap { glance in
        glance.news.flatMap { $0.new ? News(news: $0, enrollment: glance.enrollment, course: glance.course) : nil }
      } : []
    reflect =
      whole
      ? kept.compactMap { glance in
        glance.reflect.flatMap {
          $0.open > 0 ? Reflecting(reflect: $0, enrollment: glance.enrollment, course: glance.course) : nil
        }
      } : []
    let due = kept.flatMap(\.items).filter { $0.kind != .missing }.compactMap { dayOf($0.due) }
    week = (0..<7).compactMap { offset in
      calendar.date(byAdding: .day, value: offset, to: start).map { ($0, due.filter { $0 == offset }.count) }
    }
  }
}
