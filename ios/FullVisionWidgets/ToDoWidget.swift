import SwiftUI
import WidgetKit

/// How much is to do, and what is next: the Home Screen, the Lock Screen and StandBy. Titles hide while the phone is
/// locked; the count stays.
struct ToDoWidget: Widget {
  var body: some WidgetConfiguration {
    AppIntentConfiguration(kind: "ToDo", intent: ClassChoice.self, provider: Days()) { ToDoView(entry: $0) }
      .configurationDisplayName("To Do")
      .description("How much you have to do, and what is due next.")
      .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular, .accessoryInline])
  }
}

struct ToDoView: View {
  let entry: Moment
  @Environment(\.widgetFamily) private var family

  private var next: Glance.Item? { entry.items.first }
  private var alarm: Bool { entry.toDo.contains { $0.kind == .missing } }

  var body: some View {
    Group {
      switch family {
      case .accessoryCircular: circular
      case .accessoryRectangular: rectangular
      case .accessoryInline: Text(entry.signedOut ? "FullVision" : "\(entry.toDo.count) To Do")
      case .systemMedium: medium
      default: small
      }
    }
    .widgetURL(next.map { Glance.link($0.id, $0.enrollment, "piece") })
    .page()
  }

  private var small: some View {
    VStack(alignment: .leading, spacing: 3) {
      Text("To Do").font(.caption.weight(.semibold)).foregroundStyle(.secondary)
      Count(number: entry.toDo.count, alarm: alarm)
      Spacer(minLength: 0)
      if let next {
        Text(next.title).font(.subheadline.weight(.semibold)).lineLimit(next.plan == nil ? 2 : 1).privacySensitive()
        Text(Glance.when(next, on: entry.date)).font(.caption.weight(.semibold)).foregroundStyle(
          Ink.of(next, entry.date))
        if let plan = next.plan { Mine(plan: plan).lineLimit(2) }
      } else if entry.signedOut {
        OpenTheApp()
      } else {
        Text("All Caught Up").font(.subheadline)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private var medium: some View {
    let extra = entry.items.prefix(3).contains { $0.ask != nil || $0.plan != nil }
    return HStack(alignment: .top, spacing: 16) {
      VStack(alignment: .leading, spacing: 2) {
        Text("To Do").font(.caption.weight(.semibold)).foregroundStyle(.secondary)
        Count(number: entry.toDo.count, alarm: alarm)
      }
      VStack(alignment: .leading, spacing: 8) {
        if entry.items.isEmpty { entry.signedOut ? AnyView(OpenTheApp()) : AnyView(Text("All Caught Up")) }
        ForEach(entry.items.prefix(extra ? 2 : 3)) { item in
          Link(destination: Glance.link(item.id, item.enrollment, "piece")) { row(item) }
        }
        Spacer(minLength: 0)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
  }

  /// A piece: its title, its band and class, then the teacher's ask on a revision or the student's own plan.
  private func row(_ item: Glance.Item) -> some View {
    VStack(alignment: .leading, spacing: 1) {
      Text(item.title).font(.subheadline.weight(.semibold)).lineLimit(1).privacySensitive()
      Text(
        [Glance.when(item, on: entry.date), entry.many ? entry.course(item.enrollment) : ""].filter { !$0.isEmpty }
          .joined(separator: " · ")
      )
      .font(.caption).foregroundStyle(Ink.of(item, entry.date)).lineLimit(1)
      if let ask = item.ask {
        Text(ask).font(.caption).foregroundStyle(.secondary).lineLimit(2).privacySensitive()
      } else if let plan = item.plan {
        Mine(plan: plan).lineLimit(1)
      }
    }
  }

  private var circular: some View {
    ZStack {
      AccessoryWidgetBackground()
      VStack(spacing: -2) {
        if !entry.signedOut, entry.toDo.isEmpty {
          Image(systemName: "checkmark").font(.title3.bold())
        } else {
          Text("\(entry.toDo.count)").font(.title2.bold())
        }
        Text("To Do").font(.system(size: 9, weight: .semibold))
      }
    }
    .accessibilityLabel("\(entry.toDo.count) to do")
  }

  private var rectangular: some View {
    VStack(alignment: .leading, spacing: 1) {
      HStack(spacing: 4) {
        Text("\(entry.toDo.count) To Do")
        if !entry.signedOut, entry.toDo.isEmpty { Image(systemName: "checkmark.circle.fill") }
      }
      .font(.headline)
      if let next {
        Text(next.title).lineLimit(1).privacySensitive()
        Text(Glance.when(next, on: entry.date)).font(.caption)
      } else {
        Text(entry.signedOut ? "Open FullVision" : "All Caught Up")
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

/// Your Plan From Last Time, in the student's own words, on the piece it goes with.
struct Mine: View {
  let plan: String
  var body: some View {
    Text("\(Text("Your plan:").bold()) \(plan)").font(.caption).foregroundStyle(Ink.blue).privacySensitive()
  }
}
