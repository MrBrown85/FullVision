import SwiftUI
import TeacherKit

private typealias Labels = Rules.DashboardLabels

/// Class Average, To Grade, and Missing and Late, side by side. Three in a narrow window have the first on a line of
/// its own.
struct GlanceCards: View {
  let shown: Rules.Dashboard
  let model: DashboardModel
  let isNarrow: Bool

  var body: some View {
    Group {
      if isNarrow, shown.toGrade != nil {
        VStack(spacing: Look.space3) {
          average
          row {
            work
            missing
          }
        }
      } else {
        row {
          average
          work
          missing
        }
      }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.glance)
  }

  /// Every card is as tall as the tallest.
  private func row(@ViewBuilder _ cards: () -> some View) -> some View {
    HStack(spacing: Look.space3, content: cards).fixedSize(horizontal: false, vertical: true)
  }

  private var average: some View {
    let says = shown.average
    return CardButton(
      title: Labels.classAverage, value: says.value, word: says.word, level: says.level, notes: says.notes,
      spoken: says.spoken
    ) {
      model.openGradebook()
    }
    .modifier(Paper(isPressable: true))
  }

  @ViewBuilder private var work: some View {
    if let says = shown.toGrade { WorkCard(says: says, model: model) }
  }

  private var missing: some View {
    let says = shown.missingLate
    return CardButton(title: Labels.missingAndLate, value: says.value, notes: says.notes, spoken: says.spoken) {
      model.openMissing()
    }
    .modifier(Paper(isPressable: true))
  }
}

/// A number that opens its page.
private struct CardButton: View {
  let title: String
  let value: String
  var word = ""
  var level = 0.0
  let notes: [Rules.CardNote]
  /// What VoiceOver says in place of all it shows. '' when it reads as it stands.
  let spoken: String
  let press: () -> Void

  var body: some View {
    Button(action: press) {
      CardLines(title: title, isPressable: true) {
        HStack(alignment: .firstTextBaseline, spacing: Look.space2) {
          Text(value).font(.system(size: 30, weight: .bold)).monospacedDigit()
          if !word.isEmpty {
            Text(word).font(.system(size: Look.textMd, weight: .semibold)).foregroundStyle(wordColour)
          }
        }
        .lineLimit(1)
        .minimumScaleFactor(0.7)
        if !notes.isEmpty { Text(line).font(.system(size: 13.5)).lineSpacing(3) }
      }
      .contentShape([.interaction, .focusEffect], .rect(cornerRadius: Look.radius))
    }
    .buttonStyle(.plain)
    .accessibilityLabel(Text(spoken), isEnabled: !spoken.isEmpty)
  }

  /// Today's Dashboard's own (teacher/dash-overview.ts), which is not the Gradebook's.
  private var wordColour: Color {
    switch level {
    case 1: Look.score1Text
    case 2: Look.score2Text
    case 3: Look.score3Text
    default: Look.score4Text
    }
  }

  /// "4 Not Returned · Oldest 11 Days". It breaks between its parts, never inside one.
  private var line: AttributedString {
    var line = AttributedString()
    for note in notes {
      if !line.characters.isEmpty { line += AttributedString(" · ") }
      if let count = note.count {
        var number = AttributedString("\(Int(count))\u{A0}")
        number.font = .system(size: 13.5, weight: .bold).monospacedDigit()
        line += number
      }
      var words = AttributedString(notes.count > 1 ? note.words.replacing(" ", with: "\u{A0}") : note.words)
      if note.isOld {
        words.font = .system(size: 13.5, weight: .semibold)
        words.foregroundColor = Look.noticeText
      }
      line += words
    }
    return line
  }
}

/// A card's title, with what is under it on lines that match the cards beside it.
private struct CardLines<Under: View>: View {
  let title: String
  var isPressable = false
  @ViewBuilder let under: Under

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      HStack(spacing: Look.space1) {
        Text(title).font(.system(size: Look.textBase, weight: .semibold))
        if isPressable {
          Image(systemName: "chevron.right")
            .font(.system(size: 11, weight: .semibold))
            .foregroundStyle(Look.text3)
            .accessibilityHidden(true)
        }
      }
      .frame(height: 20)
      under
    }
    .multilineTextAlignment(.leading)
    .padding(.horizontal, Look.space5)
    .padding(.vertical, Look.space4)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
  }
}

/// To Grade: its number, or that the work is loading or didn't load.
private struct WorkCard: View {
  private enum Part { case number, again }

  let says: Rules.ToGradeCard
  let model: DashboardModel
  @Environment(\.openURL) private var openURL
  @FocusState private var focus: Part?
  /// Try Again was pressed: it stays while it reads, and the number takes the keyboard from it.
  @State private var isAgain = false

  private var isReading: Bool { says.load == .reading }
  private var hasNumber: Bool { model.canGrade }

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      if hasNumber {
        CardButton(title: Labels.toGrade, value: says.value, notes: says.notes, spoken: says.spoken, press: grade)
          .focused($focus, equals: .number)
      } else {
        CardLines(title: Labels.toGrade) {
          Text(isReading ? Labels.loading : Labels.notLoaded)
            .font(.system(size: Look.textBase, weight: .semibold))
            .frame(height: 36)
        }
      }
      if says.load == .more {
        // Not in the notice colour: nothing is wrong, and the rest is on its way.
        Text(Labels.loading)
          .font(.system(size: Look.textSm))
          .foregroundStyle(Look.text2)
          .padding(.horizontal, Look.space5)
          .padding(.top, -Look.space2)
          .padding(.bottom, Look.space4)
      } else if ![.ready, .off].contains(says.load) {
        again
      }
    }
    .modifier(Paper(isPressable: hasNumber))
    .onChange(of: says.load) {
      if says.load == .ready, focus == .again { focus = .number }
    }
    .spoken(problem ?? (isReading ? Labels.loading : nil))
  }

  private var problem: String? {
    switch says.load {
    case .failed: Labels.notLoaded
    case .partial: Labels.someNotLoaded
    case .reading, .ready, .more, .off: nil
    }
  }

  /// Try Again, after what is missing when the number shows without it.
  @ViewBuilder private var again: some View {
    if isAgain || !isReading {
      Wrapping(across: Look.space2, down: Look.space1) {
        if says.load == .partial {
          Text(Labels.someNotLoaded)
            .font(.system(size: Look.textSm))
            .foregroundStyle(Look.noticeText)
            .frame(height: 20)
        }
        // Not disabled while it reads, which would take the keyboard off it.
        Button(Labels.tryAgain) {
          guard !isReading else { return }
          isAgain = true
          Task { await model.look() }
        }
        .controlSize(.small)
        .opacity(isReading ? 0.45 : 1)
        .focused($focus, equals: .again)
      }
      .padding(.horizontal, Look.space5)
      .padding(.top, -Look.space2)
      .padding(.bottom, Look.space4)
    }
  }

  private func grade() { model.grade(openURL) }
}
