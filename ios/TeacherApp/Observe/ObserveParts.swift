import FullVisionKit
import SwiftUI

/// The kind of an observation as a block of colour with its word, as the phone page draws it (.m-obs-type). The
/// concern's amber is a shade darker than the web's, so its white word reads.
struct TypeBlock: View {
  let kind: String?
  let word: String?
  @ScaledMetric(relativeTo: .caption) private var height: CGFloat = 22

  var body: some View {
    if let kind, let word {
      Text(word).font(.caption.bold()).foregroundStyle(kind == "note" ? Color.ink : .white)
        .frame(minWidth: 74).padding(.vertical, 2).padding(.horizontal, 4)
        .background(Self.fills[kind] ?? .clear, in: .rect(cornerRadius: 4))
    } else {
      RoundedRectangle(cornerRadius: 4).strokeBorder(Color.hairline, style: .init(dash: [3]))
        .frame(width: 74, height: height)
        .accessibilityHidden(true)
    }
  }

  private static let fills = [
    "strength": Color(hex: 0x2E7D32), "growth": Color(hex: 0x1565C0), "concern": Color(hex: 0x9A5B00),
    "note": Color(hex: 0xF2C200),
  ]
}

/// Side by side, or one under the other at the largest text sizes, where the words would be squeezed.
struct ObsBeside<Content: View>: View {
  @Environment(\.dynamicTypeSize) private var size
  var spacing: CGFloat = 8
  @ViewBuilder var content: Content

  var body: some View {
    let layout =
      size.isAccessibilitySize
      ? AnyLayout(VStackLayout(alignment: .leading, spacing: 6)) : AnyLayout(HStackLayout(spacing: spacing))
    layout { content }
  }
}

/// Choices side by side as squared buttons, on to a second line when they don't fit. `chosen` marks the one that is on.
struct Chips: View {
  let name: String
  let choices: [(String, String)]
  let chosen: String?
  let press: (String) -> Void

  var body: some View {
    Flow(spacing: 6) {
      ForEach(choices, id: \.0) { key, word in
        Button {
          press(key)
        } label: {
          Text(word).foregroundStyle(chosen == key ? .white : Color.ink)
            .padding(.horizontal, 12).frame(minHeight: 36)
            .background(chosen == key ? Color.action : Color(hex: 0xE5E5EA), in: .rect(cornerRadius: 8))
        }
        .buttonStyle(.plain)
        .font(.subheadline.weight(chosen == key ? .bold : .regular))
        .accessibilityAddTraits(chosen == key ? .isSelected : [])
      }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(name)
  }
}

/// The four kinds; a tap on the chosen one clears it, as the phone page's tabs do.
struct TypeChoices: View {
  @Binding var kind: String?
  @Environment(Teacher.self) private var teacher
  @State private var kinds: [Choice] = []

  var body: some View {
    Chips(name: "Type", choices: kinds.map { ($0.id, $0.title) }, chosen: kind) { kind = kind == $0 ? nil : $0 }
      .task { kinds = await teacher.engine.kinds() ?? kinds }
  }
}

/// A tag with its words.
struct TagChip: View {
  let label: String

  var body: some View {
    Text(label).font(.caption).foregroundStyle(Color.ink)
      .padding(.horizontal, 8).padding(.vertical, 3)
      .background(Color.said, in: .rect(cornerRadius: 6))
  }
}

/// A note at the foot of the screen for six seconds with Undo, which a delete or a Save and Next leaves.
struct UndoNotice: Equatable {
  let id = UUID()
  let text: String
  /// Nil for a plain line, such as a save that did not go through.
  var undo: (@MainActor () async -> Void)?

  static func == (lhs: UndoNotice, rhs: UndoNotice) -> Bool { lhs.id == rhs.id }
}

extension View {
  func undoBar(_ notice: Binding<UndoNotice?>) -> some View {
    safeAreaInset(edge: .bottom) {
      if let now = notice.wrappedValue {
        HStack {
          Text(now.text).foregroundStyle(Color.ink)
          Spacer(minLength: 12)
          if let undo = now.undo {
            Button("Undo") {
              notice.wrappedValue = nil
              Task { await undo() }
            }
            .buttonStyle(.bordered)
          }
        }
        .padding(12)
        .background(.regularMaterial, in: .rect(cornerRadius: 12))
        .padding(.horizontal, 16).padding(.bottom, 8)
        .task(id: now.id) {
          try? await Task.sleep(for: .seconds(6))
          if notice.wrappedValue == now { notice.wrappedValue = nil }
        }
      }
    }
  }
}

/// Dates as the phone page words them: Today, Yesterday, the weekday within the week, else "Fri, Dec 11".
enum ObsWhen {
  private static let calendar = Calendar.current
  private static let locale = Locale(identifier: "en_CA")

  static func date(day: String) -> Date? {
    let parts = day.split(separator: "-").compactMap { Int($0) }
    guard parts.count == 3 else { return nil }
    return calendar.date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2], hour: 12))
  }

  static func dayLabel(_ day: String, now: Date = .now) -> String {
    guard let date = date(day: day) else { return day }
    let back = calendar.dateComponents([.day], from: calendar.startOfDay(for: date), to: calendar.startOfDay(for: now))
    switch back.day ?? 0 {
    case ...0: return "Today"
    case 1: return "Yesterday"
    case 2..<7: return date.formatted(.dateTime.weekday(.wide).locale(locale))
    default:
      let sameYear = calendar.isDate(date, equalTo: now, toGranularity: .year)
      let style = Date.FormatStyle(date: .omitted, time: .omitted, locale: locale).weekday(.abbreviated).month(
        .abbreviated
      ).day()
      return (sameYear ? style : style.year()).format(date)
    }
  }

  /// "12:00 p.m."
  static func time(_ iso: String) -> String {
    let whole = Date.ISO8601FormatStyle(includingFractionalSeconds: false)
    guard
      let date = (try? Date(iso, strategy: Date.ISO8601FormatStyle(includingFractionalSeconds: true)))
        ?? (try? Date(iso, strategy: whole))
    else { return "" }
    return date.formatted(.dateTime.hour().minute().locale(locale))
  }

  /// "Oct 16"
  static func short(_ day: String) -> String? {
    date(day: day)?.formatted(.dateTime.month(.abbreviated).day().locale(locale))
  }
}

/// One grey track of choices with a white thumb on the chosen one, words on one line: the phone page's
/// `.m-segmented` (.m-obs-track). None is lit when the value is none of them.
struct Track: View {
  let name: String
  @Binding var chosen: String
  let choices: [(title: String, value: String)]

  var body: some View {
    HStack(spacing: 0) {
      ForEach(choices, id: \.value) { choice in
        let isOn = choice.value == chosen
        Button {
          chosen = choice.value
        } label: {
          Text(choice.title).font(.subheadline.weight(isOn ? .semibold : .regular))
            .foregroundStyle(isOn ? Color.ink : Color.ink2).lineLimit(1).minimumScaleFactor(0.7)
            .padding(.horizontal, 4).frame(maxWidth: .infinity, minHeight: 44)
            .background {
              if isOn {
                RoundedRectangle(cornerRadius: 7).fill(.white).shadow(color: .black.opacity(0.12), radius: 1, y: 1)
              }
            }
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(isOn ? .isSelected : [])
      }
    }
    .padding(2)
    .background(Color(hex: 0xE5E5EA), in: .rect(cornerRadius: 9))
    .accessibilityElement(children: .contain)
    .accessibilityLabel(name)
  }
}
