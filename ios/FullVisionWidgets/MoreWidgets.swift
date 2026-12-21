import SwiftUI
import WidgetKit

/// The teacher's newest bulletin. A photo of the board fills the widget.
struct BulletinWidget: Widget {
  var body: some WidgetConfiguration {
    AppIntentConfiguration(kind: "Bulletin", intent: ClassChoice.self, provider: Days(ranks: false)) {
      BulletinView(entry: $0)
    }
    .configurationDisplayName("Bulletin")
    .description("Your teacher’s newest bulletin.")
    .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
  }
}

struct BulletinView: View {
  let entry: Moment
  @Environment(\.widgetFamily) private var family

  private var newest: Glance? {
    (entry.glances ?? []).filter { $0.news != nil }.max {
      ($0.news?.at ?? .distantPast) < ($1.news?.at ?? .distantPast)
    }
  }
  private var photo: UIImage? {
    guard let newest, newest.news?.photo == true else { return nil }
    return UIImage(contentsOfFile: Glance.photo(newest.enrollment).path)
  }

  var body: some View {
    let news = newest?.news
    VStack(alignment: .leading, spacing: 4) {
      HStack(spacing: 6) {
        if news?.new == true { Circle().fill(Ink.blue).frame(width: 8, height: 8).accessibilityLabel("New") }
        Text(newest?.course ?? "Bulletins").font(.caption.weight(.semibold))
        Spacer(minLength: 0)
        if let at = news?.at { Text(at, format: .dateTime.weekday(.abbreviated)).font(.caption) }
      }
      .foregroundStyle(photo == nil ? Color.secondary : .white)
      // Words read from the top; over a photo, they sit at the bottom.
      if photo != nil { Spacer(minLength: 0) }
      if let news {
        Text(news.body.isEmpty ? "Photo" : news.body)
          .font(photo == nil && family != .systemSmall ? .title3.weight(.medium) : .subheadline.weight(.medium))
          .lineLimit(photo == nil ? 10 : 3)
          .foregroundStyle(photo == nil ? Color.primary : .white).privacySensitive()
      } else if entry.signedOut {
        OpenTheApp()
      } else {
        Text("No bulletins yet.").font(.subheadline).foregroundStyle(.secondary)
      }
      if photo == nil { Spacer(minLength: 0) }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    .widgetURL(Glance.link(nil, newest?.enrollment, "bulletins"))
    .containerBackground(for: .widget) {
      if let photo {
        Image(uiImage: photo).resizable().scaledToFill()
          // A whiteboard is bright: dark enough at the top and bottom for white words.
          .overlay(
            LinearGradient(
              stops: [
                .init(color: .black.opacity(0.7), location: 0), .init(color: .black.opacity(0.2), location: 0.35),
                .init(color: .black.opacity(0.25), location: 0.55), .init(color: .black.opacity(0.85), location: 1),
              ], startPoint: .top, endPoint: .bottom))
      } else {
        Color(uiColor: .systemBackground)
      }
    }
  }
}

/// Work that came back and has not been opened: the titles only, never the result, so a locked phone shows no grade.
struct BackWidget: Widget {
  var body: some WidgetConfiguration {
    AppIntentConfiguration(kind: "Back", intent: ClassChoice.self, provider: Days(ranks: false)) { BackView(entry: $0) }
      .configurationDisplayName("Returned Work")
      .description("Returned work not yet opened.")
      .supportedFamilies([.systemSmall, .systemMedium])
  }
}

struct BackView: View {
  let entry: Moment
  @Environment(\.widgetFamily) private var family

  var body: some View {
    let back = (entry.glances ?? []).flatMap { $0.back ?? [] }
    VStack(alignment: .leading, spacing: 4) {
      Label("Returned Work", systemImage: "tray.and.arrow.down.fill").font(.caption.weight(.semibold))
        .foregroundStyle(Ink.blue)
      if back.isEmpty {
        Spacer(minLength: 0)
        Text(entry.signedOut ? "Open FullVision to see your work." : "Nothing new back.").font(.subheadline)
          .foregroundStyle(.secondary)
      } else {
        Text("\(back.count)").font(.system(size: 34, weight: .bold, design: .rounded))
        Spacer(minLength: 0)
        ForEach(back.prefix(family == .systemSmall ? 1 : 3)) { piece in
          Link(destination: Glance.link(piece.id, piece.enrollment, "feedback")) {
            Text(piece.title).font(.subheadline.weight(.semibold)).lineLimit(1).privacySensitive()
          }
        }
        Text("See Your Feedback").font(.caption.weight(.semibold)).foregroundStyle(Ink.blue)
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    .widgetURL(back.first.map { Glance.link($0.id, $0.enrollment, "feedback") })
    .page()
  }
}

/// Reflections open to answer, and the one that closes first.
struct ReflectWidget: Widget {
  var body: some WidgetConfiguration {
    AppIntentConfiguration(kind: "Reflect", intent: ClassChoice.self, provider: Days(ranks: false)) {
      ReflectWidgetView(entry: $0)
    }
    .configurationDisplayName("Reflect")
    .description("Reflections open for you to answer.")
    .supportedFamilies([.systemSmall, .accessoryCircular, .accessoryRectangular])
  }
}

struct ReflectWidgetView: View {
  let entry: Moment
  @Environment(\.widgetFamily) private var family

  var body: some View {
    let reflects = (entry.glances ?? []).compactMap { glance in glance.reflect.map { (glance.enrollment, $0) } }
    let open = reflects.map(\.1.open).reduce(0, +)
    let next = reflects.filter { $0.1.next != nil }.min {
      ($0.1.closes ?? .distantFuture) < ($1.1.closes ?? .distantFuture)
    }
    Group {
      switch family {
      case .accessoryCircular:
        ZStack {
          AccessoryWidgetBackground()
          VStack(spacing: -2) {
            Image(systemName: "questionmark.bubble").font(.caption)
            Text("\(open)").font(.title3.bold())
          }
        }
      case .accessoryRectangular:
        VStack(alignment: .leading, spacing: 1) {
          Text("\(open) to Reflect On").font(.headline)
          if let title = next?.1.next { Text(title).lineLimit(1).privacySensitive() }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      default:
        VStack(alignment: .leading, spacing: 4) {
          Label("Reflect", systemImage: "questionmark.bubble.fill").font(.caption.weight(.semibold))
            .foregroundStyle(Ink.purple)
          Count(number: open, size: 34)
          Spacer(minLength: 0)
          if let reflect = next?.1, let title = reflect.next {
            Text(title).font(.subheadline.weight(.semibold)).lineLimit(2).privacySensitive()
            if let closes = reflect.closes {
              Text("Closes \(closes.formatted(.dateTime.weekday(.wide)))").font(.caption).foregroundStyle(.secondary)
            }
          } else if entry.signedOut {
            OpenTheApp()
          }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
      }
    }
    .widgetURL(Glance.link(nil, next?.0, "reflect"))
    .page()
  }
}
