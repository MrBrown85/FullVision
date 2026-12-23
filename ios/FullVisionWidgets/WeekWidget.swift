import SwiftUI
import WidgetKit

/// This Week: what still needs doing, then the school week's five days with what is due on each.
struct WeekWidget: Widget {
  var body: some WidgetConfiguration {
    AppIntentConfiguration(kind: "Week", intent: ClassChoice.self, provider: Days()) { WeekView(entry: $0) }
      .configurationDisplayName("This Week")
      .description("What is due each day this week.")
      .supportedFamilies([.systemLarge])
  }
}

struct WeekView: View {
  let entry: Moment
  private let calendar = Calendar.current

  /// Monday to Friday of this week, or next week from Saturday on.
  private var days: [Date] {
    let today = calendar.startOfDay(for: entry.date)
    let weekday = calendar.component(.weekday, from: today)  // Sunday is 1.
    let toMonday = weekday == 1 ? 1 : weekday == 7 ? 2 : 2 - weekday
    guard let monday = calendar.date(byAdding: .day, value: toMonday, to: today) else { return [] }
    return (0..<5).compactMap { calendar.date(byAdding: .day, value: $0, to: monday) }
  }

  private func due(on day: Date) -> [Glance.Item] {
    entry.items.filter { item in
      item.kind == .due && !entry.toDo.contains(item) && item.due.map { calendar.isDate($0, inSameDayAs: day) } == true
    }
  }

  /// What needs doing now, today's work included, which on a weekend is not in the five days.
  private var now: [Glance.Item] { entry.toDo }

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      HStack(alignment: .firstTextBaseline) {
        Text(
          calendar.component(.weekday, from: entry.date) == 1 || calendar.component(.weekday, from: entry.date) == 7
            ? "Next Week" : "This Week"
        ).font(.headline)
        Spacer()
        Text("To Do").font(.caption.weight(.semibold)).foregroundStyle(.secondary)
        Count(number: entry.toDo.count, alarm: now.contains { $0.kind == .missing }, size: 22)
      }
      if entry.signedOut { OpenTheApp() }
      ForEach(now.prefix(3)) { item in line(item, Glance.when(item, on: entry.date)) }
      strip
      ForEach(days.flatMap(due).prefix(max(2, 5 - min(3, now.count)))) { item in
        line(item, item.due.map { $0.formatted(.dateTime.weekday(.abbreviated)) } ?? "")
      }
      if !entry.signedOut, days.flatMap(due).isEmpty {
        Text("Nothing due these five days.").foregroundStyle(.secondary)
      }
      Spacer(minLength: 0)
    }
    .widgetURL(Glance.link(nil, nil, "assignments"))
    .page()
  }

  /// The five days: today ringed, a dot for each piece due.
  private var strip: some View {
    HStack(spacing: 6) {
      ForEach(days, id: \.self) { day in
        let today = calendar.isDate(day, inSameDayAs: entry.date)
        VStack(spacing: 4) {
          Text(day.formatted(.dateTime.weekday(.abbreviated))).font(.caption2.weight(.semibold))
            .foregroundStyle(.secondary)
          Text(day.formatted(.dateTime.day())).font(.headline)
          HStack(spacing: 3) {
            ForEach(due(on: day).prefix(3)) { _ in Circle().fill(Ink.blue).frame(width: 6, height: 6) }
          }
          .frame(height: 6)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 6)
        .background(today ? Ink.blue.opacity(0.12) : .clear, in: .rect(cornerRadius: 8))
      }
    }
  }

  private func line(_ item: Glance.Item, _ when: String) -> some View {
    Link(destination: Glance.link(item.id, item.enrollment, "piece")) {
      HStack(alignment: .firstTextBaseline, spacing: 8) {
        Text(when).font(.caption.weight(.semibold)).foregroundStyle(Ink.of(item, entry.date))
          .frame(width: item.kind == .due && when.count <= 3 ? 34 : nil, alignment: .leading)
        VStack(alignment: .leading, spacing: 0) {
          Text(item.title).font(.subheadline.weight(.semibold)).lineLimit(1).privacySensitive()
          if entry.many { Text(entry.course(item.enrollment)).font(.caption).foregroundStyle(.secondary) }
        }
      }
    }
  }
}
