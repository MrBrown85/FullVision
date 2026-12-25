import SwiftUI
import TeacherKit

private typealias Labels = Rules.ReportingLabels

/// A date with no day yet. A press opens a calendar with none chosen: nothing is saved until a day in it is pressed, as on
/// the web, and closing it leaves the date empty.
struct EmptyDay<Face: View>: View {
  let name: String
  /// The earliest it can be. '' for any.
  var first = ""
  /// The day whose month it opens on. '' for the earliest it can be, or today.
  var opensOn = ""
  let give: (String) -> Void
  @ViewBuilder let face: Face
  @State private var isOpen = false

  var body: some View {
    Button {
      isOpen = true
    } label: {
      face
    }
    .buttonStyle(.plain)
    .accessibilityLabel("\(name): \(Rules.ObservationsLabels.none)")
    .popover(isPresented: $isOpen, arrowEdge: .bottom) {
      DayCalendar(name: name, first: first, opensOn: opensOn) {
        isOpen = false
        give($0)
      }
    }
  }
}

/// A month to choose a day in, with none chosen. It is drawn as Write Comments' own (ReportedOnPart.swift). The arrows
/// go from day to day, and Return chooses.
struct DayCalendar: View {
  let name: String
  let first: String
  let choose: (String) -> Void
  @State private var at: Date
  /// The arrows have been pressed, so the day they are on shows.
  @State private var isByKeys = false
  @FocusState private var hasKeyboard: Bool

  private static let week = ["S", "M", "T", "W", "T", "F", "S"]
  private static let days = Calendar(identifier: .gregorian)

  init(name: String, first: String, opensOn: String, choose: @escaping (String) -> Void) {
    (self.name, self.first, self.choose) = (name, first, choose)
    _at = State(initialValue: Day.date(opensOn) ?? Day.date(first) ?? .now)
  }

  var body: some View {
    let month = Self.days.dateInterval(of: .month, for: at)?.start ?? at
    let count = Self.days.range(of: .day, in: .month, for: at)?.count ?? 0
    VStack(alignment: .leading, spacing: Look.space2) {
      HStack {
        Text(month.formatted(.dateTime.month(.wide).year())).bold()
        Spacer()
        turn("chevron.left", Labels.monthBefore, by: -1)
        turn("chevron.right", Labels.monthAfter, by: 1)
      }
      LazyVGrid(columns: Array(repeating: GridItem(.fixed(32), spacing: 2), count: 7), spacing: 2) {
        ForEach(Self.week.indices, id: \.self) {
          Text(Self.week[$0]).font(.system(size: Look.textXs)).foregroundStyle(Look.text2).accessibilityHidden(true)
        }
        ForEach(1..<Self.days.component(.weekday, from: month), id: \.self) { _ in Color.clear.frame(height: 28) }
        ForEach(0..<count, id: \.self) { day(Self.days.date(byAdding: .day, value: $0, to: month) ?? month) }
      }
      .focusable().focused($hasKeyboard).focusEffectDisabled()
      .onKeyPress(keys: [.leftArrow, .rightArrow, .upArrow, .downArrow]) { press in
        let by: [KeyEquivalent: Int] = [.leftArrow: -1, .rightArrow: 1, .upArrow: -7, .downArrow: 7]
        // The first press shows where they start.
        if isByKeys { go(.day, by[press.key] ?? 0) }
        isByKeys = true
        return .handled
      }
      .onKeyPress(.return) {
        guard isByKeys, !isOff(at) else { return .ignored }
        choose(Day.of(at))
        return .handled
      }
    }
    .padding(Look.space3)
    .frame(width: 262)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(name)
    .onAppear { hasKeyboard = true }
  }

  private func isOff(_ day: Date) -> Bool { Day.of(day) < first }

  private func go(_ part: Calendar.Component, _ by: Int) {
    at = Self.days.date(byAdding: part, value: by, to: at) ?? at
  }

  private func turn(_ icon: String, _ name: String, by months: Int) -> some View {
    Button(name, systemImage: icon) { go(.month, months) }.labelStyle(.iconOnly).help(name)
  }

  private func day(_ day: Date) -> some View {
    let isLit = isByKeys && Day.of(day) == Day.of(at)
    return Button {
      choose(Day.of(day))
    } label: {
      Text("\(Self.days.component(.day, from: day))")
        .foregroundStyle(isOff(day) ? Look.text3 : Look.text)
        .frame(width: 32, height: 28)
        .overlay { if isLit { RoundedRectangle(cornerRadius: 6).strokeBorder(Look.active, lineWidth: 2) } }
        .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .disabled(isOff(day))
    .accessibilityLabel(day.formatted(date: .long, time: .omitted))
  }
}
