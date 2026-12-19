import SwiftUI
import WidgetKit

/// Right Now: the one thing that matters most, then what follows it (Shared/RightNow.swift). The widget to tell a class
/// about; the others stay for students who want them.
struct RightNowWidget: Widget {
  var body: some WidgetConfiguration {
    AppIntentConfiguration(kind: "RightNow", intent: ClassChoice.self, provider: Days()) { RightNowView(entry: $0) }
      .configurationDisplayName("Right Now")
      .description("The one thing that matters most right now.")
      .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular, .accessoryInline])
  }
}

struct RightNowView: View {
  let entry: Moment
  @Environment(\.widgetFamily) private var family

  private var list: [RightNow] { RightNow.list(entry.glances ?? [], on: entry.date) }

  var body: some View {
    let first = list[0]
    Group {
      if entry.signedOut {
        VStack(alignment: .leading) {
          Text("Right Now").font(.caption.weight(.semibold)).foregroundStyle(.secondary)
          Spacer(minLength: 0)
          OpenTheApp()
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      } else {
        switch family {
        case .accessoryInline: Text("\(first.label.components(separatedBy: " · ")[0]): \(first.title)")
        case .accessoryRectangular:
          VStack(alignment: .leading, spacing: 1) {
            Label(first.label, systemImage: Self.icon(first.kind)).font(.headline)
            Text(first.title).lineLimit(2).privacySensitive()
          }
          .frame(maxWidth: .infinity, alignment: .leading)
        case .systemMedium: medium(first)
        default: big(first)
        }
      }
    }
    .widgetURL(entry.signedOut ? nil : first.link)
    .page()
  }

  /// The one thing: what it is, large, under its label.
  private func big(_ now: RightNow) -> some View {
    VStack(alignment: .leading, spacing: 6) {
      Text("Right Now").font(.caption.weight(.semibold)).foregroundStyle(.secondary)
      Spacer(minLength: 0)
      Image(systemName: Self.icon(now.kind)).font(.title2).foregroundStyle(Self.tone(now.kind))
      Text(now.title).font(.headline).lineLimit(3).privacySensitive()
      Text(now.label).font(.caption.weight(.semibold)).foregroundStyle(Self.tone(now.kind)).lineLimit(1)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  /// The one thing, and the two after it.
  private func medium(_ now: RightNow) -> some View {
    HStack(alignment: .top, spacing: 16) {
      big(now).frame(maxWidth: .infinity)
      if list.count > 1 {
        VStack(alignment: .leading, spacing: 10) {
          Text("Then").font(.caption.weight(.semibold)).foregroundStyle(.secondary)
          ForEach(list.dropFirst().prefix(2)) { next in
            Link(destination: next.link) {
              VStack(alignment: .leading, spacing: 1) {
                Text(next.title).font(.subheadline.weight(.semibold)).lineLimit(1).privacySensitive()
                Text(next.label).font(.caption).foregroundStyle(Self.tone(next.kind)).lineLimit(1)
              }
            }
          }
          Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      }
    }
  }

  static func icon(_ kind: RightNow.Kind) -> String {
    switch kind {
    case .missing, .late: "exclamationmark.circle.fill"
    case .revise: "arrow.clockwise.circle.fill"
    case .today: "clock.fill"
    case .back: "tray.and.arrow.down.fill"
    case .news: "megaphone.fill"
    case .tomorrow, .next: "calendar"
    case .reflect: "questionmark.bubble.fill"
    case .done: "checkmark.circle.fill"
    }
  }

  static func tone(_ kind: RightNow.Kind) -> Color {
    switch kind {
    case .missing, .late: Ink.red
    case .revise, .reflect: Ink.purple
    case .today: Ink.amber
    case .back, .news: Ink.blue
    case .tomorrow, .next: .secondary
    case .done: Ink.green
    }
  }
}
