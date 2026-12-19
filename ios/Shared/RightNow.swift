import Foundation

/// Right Now (Colin, Dec 19, on the council's advice): the one thing that matters most, with no swiping and nothing on a
/// hidden page. In order: Missing, Not Handed In Yet, a revision, due today, work that came back, a new bulletin, due
/// tomorrow, a reflection open, the next piece due, and All Caught Up.
struct RightNow: Hashable, Identifiable {
  enum Kind: Int, Hashable { case missing, late, revise, today, back, news, tomorrow, reflect, next, done }

  let kind: Kind
  /// What it is about: a piece's title, or the bulletin's words.
  let title: String
  /// "Missing", "Due Today", "Came Back", "New Bulletin", "Closes Friday".
  let label: String
  let link: URL
  var id: String { "\(kind.rawValue)\(link.absoluteString)\(title)" }

  /// Everything that could be shown, most urgent first; never empty.
  static func list(_ glances: [Glance], on day: Date, calendar: Calendar = .current) -> [RightNow] {
    var all: [RightNow] = []
    let many = glances.count > 1
    for glance in glances {
      let course = many ? " · " + glance.course : ""
      for item in glance.items {
        let label = Glance.when(item, on: day)
        let kind: Kind? =
          switch item.kind {
          case .missing: .missing
          case .revise: .revise
          case .due:
            switch label {
            case "Not Handed In Yet": .late
            case "Due Today": .today
            case "Due Tomorrow": .tomorrow
            default: .next
            }
          }
        if let kind {
          all.append(RightNow(kind: kind, title: item.title, label: label + course, link: piece(item)))
        }
      }
      for back in glance.back ?? [] {
        all.append(
          RightNow(
            kind: .back, title: back.title, label: "Came Back" + course,
            link: Glance.link(back.id, back.enrollment, "feedback")))
      }
      if let news = glance.news, news.new {
        all.append(
          RightNow(
            kind: .news, title: news.body.isEmpty ? "Photo" : news.body, label: "New Bulletin" + course,
            link: Glance.link(nil, glance.enrollment, "bulletins")))
      }
      if let reflect = glance.reflect, reflect.open > 0, let title = reflect.next {
        let closes = reflect.closes.map { "Closes " + $0.formatted(.dateTime.weekday(.wide)) } ?? "Reflect"
        all.append(
          RightNow(
            kind: .reflect, title: title, label: closes + course, link: Glance.link(nil, glance.enrollment, "reflect")))
      }
    }
    let due = { (one: RightNow) in glances.flatMap(\.items).first { piece($0) == one.link }?.due ?? .distantFuture }
    let sorted = all.enumerated().sorted { x, y in
      if x.element.kind != y.element.kind { return x.element.kind.rawValue < y.element.kind.rawValue }
      let (a, b) = (due(x.element), due(y.element))
      return a == b ? x.offset < y.offset : a < b
    }
    .map(\.element)
    return sorted.isEmpty
      ? [
        RightNow(
          kind: .done, title: "All Caught Up", label: "Nothing to do", link: Glance.link(nil, nil, "assignments"))
      ]
      : sorted
  }

  private static func piece(_ item: Glance.Item) -> URL { Glance.link(item.id, item.enrollment, "piece") }
}
