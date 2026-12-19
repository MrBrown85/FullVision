import SwiftUI
import WidgetKit

/// FullVision's widgets (Colin, Dec 19): how much is to do, and what is next, across every class open in the app. They
/// read what the app last wrote (Shared/Glance.swift) and ask nothing of the server. On a locked phone the titles are
/// hidden; the count stays.
@main
struct FullVisionWidgets: WidgetBundle {
  var body: some Widget { ToDoWidget() }
}

struct ToDoWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "ToDo", provider: Days()) { ToDoView(entry: $0) }
      .configurationDisplayName("To Do")
      .description("How much you have to do, and what is due next.")
      .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular, .accessoryInline])
  }
}

struct Moment: TimelineEntry {
  let date: Date
  /// nil: no one is signed in.
  let glances: [Glance]?
}

/// One moment for now and one for each of the next seven midnights, so Due Tomorrow becomes Due Today on its own.
struct Days: TimelineProvider {
  func placeholder(in context: Context) -> Moment { Moment(date: Date(), glances: [Self.sample]) }
  func getSnapshot(in context: Context, completion: @escaping (Moment) -> Void) {
    let kept = Glance.all()
    completion(Moment(date: Date(), glances: context.isPreview && kept.isEmpty ? [Self.sample] : kept))
  }
  func getTimeline(in context: Context, completion: @escaping (Timeline<Moment>) -> Void) {
    let kept = Glance.all()
    let glances = kept.isEmpty ? nil : kept
    let today = Calendar.current.startOfDay(for: Date())
    let midnights = (1...7).compactMap { Calendar.current.date(byAdding: .day, value: $0, to: today) }
    let moments = [Moment(date: Date(), glances: glances)] + midnights.map { Moment(date: $0, glances: glances) }
    completion(Timeline(entries: moments, policy: .atEnd))
  }

  /// The gallery's example: Demo Mode's science fair proposal.
  static let sample = Glance(
    enrollment: "sample", course: "Science 8",
    items: [
      Glance.Item(
        id: "1", title: "Science Fair Proposal", kind: .due,
        due: Calendar.current.date(byAdding: .day, value: 1, to: Date()),
        enrollment: "sample")
    ])
}

struct ToDoView: View {
  let entry: Moment
  @Environment(\.widgetFamily) private var family

  private var items: [Glance.Item] { Glance.sorted((entry.glances ?? []).flatMap(\.items)) }
  private var toDo: [Glance.Item] { Glance.toDo(items, on: entry.date) }
  private var next: Glance.Item? { items.first }
  private var alarm: Bool { toDo.contains { $0.kind == .missing } }

  var body: some View {
    Group {
      switch family {
      case .accessoryCircular: circular
      case .accessoryRectangular: rectangular
      case .accessoryInline: Text(entry.glances == nil ? "FullVision" : "\(toDo.count) To Do")
      case .systemMedium: medium
      default: small
      }
    }
    .widgetURL(next.flatMap(Self.link))
    .containerBackground(for: .widget) { Color.white }
  }

  private var small: some View {
    VStack(alignment: .leading, spacing: 4) {
      Text("To Do").font(.caption.weight(.semibold)).foregroundStyle(.secondary)
      number
      Spacer(minLength: 0)
      if let next {
        Text(next.title).font(.subheadline.weight(.semibold)).lineLimit(2).privacySensitive()
        Text(Self.when(next, on: entry.date)).font(.caption.weight(.semibold)).foregroundStyle(
          Self.colour(next, entry.date))
      } else {
        Text(entry.glances == nil ? "Open FullVision to see your work." : "All Caught Up").font(.subheadline)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private var medium: some View {
    HStack(alignment: .top, spacing: 16) {
      VStack(alignment: .leading, spacing: 2) {
        Text("To Do").font(.caption.weight(.semibold)).foregroundStyle(.secondary)
        number
      }
      VStack(alignment: .leading, spacing: 8) {
        if items.isEmpty {
          Text(entry.glances == nil ? "Open FullVision to see your work." : "All Caught Up").font(.subheadline)
        }
        ForEach(items.prefix(3)) { item in
          Link(destination: Self.link(item) ?? URL(string: "fullvision://")!) {
            VStack(alignment: .leading, spacing: 1) {
              Text(item.title).font(.subheadline.weight(.semibold)).lineLimit(1).privacySensitive()
              Text([Self.when(item, on: entry.date), course(item)].filter { !$0.isEmpty }.joined(separator: " · "))
                .font(.caption).foregroundStyle(Self.colour(item, entry.date)).lineLimit(1)
            }
          }
        }
        Spacer(minLength: 0)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
  }

  /// The count, with a green check when nothing is left to do today (Colin, Dec 19), so 0 reads as done.
  private var number: some View {
    HStack(alignment: .center, spacing: 6) {
      Text("\(toDo.count)").font(.system(size: 44, weight: .bold, design: .rounded))
        .foregroundStyle(alarm ? Self.red : Self.ink)
      if done {
        Image(systemName: "checkmark.circle.fill").font(.title2).foregroundStyle(Self.green)
          .accessibilityLabel("Done for today")
      }
    }
  }

  private var done: Bool { entry.glances != nil && toDo.isEmpty }

  private var circular: some View {
    ZStack {
      AccessoryWidgetBackground()
      VStack(spacing: -2) {
        if done {
          Image(systemName: "checkmark").font(.title3.bold())
        } else {
          Text("\(toDo.count)").font(.title2.bold())
        }
        Text("To Do").font(.system(size: 9, weight: .semibold))
      }
    }
    .accessibilityLabel("\(toDo.count) to do")
  }

  private var rectangular: some View {
    VStack(alignment: .leading, spacing: 1) {
      HStack(spacing: 4) {
        Text("\(toDo.count) To Do")
        if done { Image(systemName: "checkmark.circle.fill") }
      }
      .font(.headline)
      if let next {
        Text(next.title).lineLimit(1).privacySensitive()
        Text(Self.when(next, on: entry.date)).font(.caption)
      } else {
        Text(entry.glances == nil ? "Open FullVision" : "All Caught Up")
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private func course(_ item: Glance.Item) -> String {
    (entry.glances ?? []).count > 1 ? (entry.glances?.first { $0.enrollment == item.enrollment }?.course ?? "") : ""
  }

  /// Its band's words, as Assignments says them, for the day the widget shows.
  static func when(_ item: Glance.Item, on day: Date) -> String {
    let calendar = Calendar.current
    let weekday = { (date: Date) in date.formatted(.dateTime.weekday(.abbreviated)) }
    switch item.kind {
    case .missing: return "Missing"
    case .revise: return item.due.map { "Revise by " + weekday($0) } ?? "Needs Revision"
    case .due:
      guard let due = item.due else { return "No Due Date" }
      let days =
        calendar.dateComponents([.day], from: calendar.startOfDay(for: day), to: calendar.startOfDay(for: due))
        .day ?? 0
      switch days {
      case ..<0: return "Not Handed In Yet"
      case 0: return "Due Today"
      case 1: return "Due Tomorrow"
      case 2..<7: return "Due " + due.formatted(.dateTime.weekday(.wide))
      default: return "Due " + due.formatted(.dateTime.month(.abbreviated).day())
      }
    }
  }

  static func colour(_ item: Glance.Item, _ day: Date) -> Color {
    switch item.kind {
    case .missing: red
    case .revise: Color(red: 0.494, green: 0.133, blue: 0.808)
    case .due: when(item, on: day) == "Due Today" ? Color(red: 0.6, green: 0.4, blue: 0) : .secondary
    }
  }

  /// fullvision://piece/<id>?class=<enrollment>: the app opens that piece on Assignments.
  static func link(_ item: Glance.Item) -> URL? {
    var parts = URLComponents()
    (parts.scheme, parts.host, parts.path) = ("fullvision", "piece", "/" + item.id)
    parts.queryItems = [URLQueryItem(name: "class", value: item.enrollment)]
    return parts.url
  }

  static let red = Color(red: 0.776, green: 0.157, blue: 0.157)
  static let green = Color(red: 0.141, green: 0.541, blue: 0.239)
  static let ink = Color(red: 0.11, green: 0.11, blue: 0.118)
}
