import SwiftUI
import TeacherKit

private typealias Labels = Rules.StudentLabels

// What the page's tabs draw with. Each has its twin in features/student/web.

/// A grade's words on a tint of its level.
struct LevelPill: View {
  let text: String
  let level: Double
  var size = Look.textSm

  init(_ shown: Rules.LevelShown) { (text, level) = (shown.text, shown.level) }
  init(_ shown: Door.Shown, size: CGFloat = Look.textSm) { (text, level, self.size) = (shown.text, shown.level, size) }
  init(_ text: String, _ level: Double) { (self.text, self.level) = (text, level) }

  var body: some View {
    if !text.isEmpty {
      Text(text)
        .font(.system(size: size, weight: .bold))
        .foregroundStyle(level == 0 ? Look.text2 : Look.markWords(level))
        .padding(.horizontal, 9)
        .padding(.vertical, 3)
        .background(level == 0 ? Look.surface2 : Look.markSoft(level), in: .rect(cornerRadius: 6))
        .fixedSize()
    }
  }
}

/// Buttons that narrow a list to one kind, each with how many there are when that is given.
struct ShowChips<Id: Hashable>: View {
  struct Chip: Identifiable {
    let id: Id
    let name: String
    var count: Double?
    /// The level it is for, which gives it a dot. 0 for none.
    var level: Double = 0
  }

  var label = Labels.show
  let chips: [Chip]
  let chosen: Id
  let choose: (Id) -> Void

  var body: some View {
    Wrapping(across: Look.space2, down: Look.space2) {
      ForEach(chips) { chip in
        Toggle(
          isOn: Binding {
            chip.id == chosen
          } set: { _ in
            choose(chip.id)
          }
        ) {
          HStack(spacing: 6) {
            if chip.level > 0 { LevelDot(level: chip.level).clipShape(.circle) }
            Text(chip.count.map { "\(chip.name) \(Int($0))" } ?? chip.name).font(.system(size: Look.textSm))
          }
        }
        .toggleStyle(.button)
      }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(label)
  }
}

/// A chip for the one thing a list is narrowed to. A press shows all of it.
struct OnlyChip: View {
  let name: String
  let spoken: String
  let clear: () -> Void

  var body: some View {
    Button(action: clear) {
      HStack(spacing: 6) {
        Text(name).lineLimit(1)
        Image(systemName: "xmark").imageScale(.small)
      }
      .font(.system(size: Look.textSm, weight: .semibold))
      .foregroundStyle(Look.link)
      .padding(.horizontal, 10)
      .frame(minHeight: 26)
      .background(Look.activeLight, in: .rect(cornerRadius: Look.radiusXs))
      .contentShape(.rect)
    }
    .buttonStyle(.bare)
    .accessibilityLabel(spoken)
  }
}

extension Door.PieceStatus {
  var words: String {
    switch self {
    case .missing: Labels.missing
    case .late: Labels.late
    case .excused: Labels.excused
    }
  }
}

/// Missing, Late or Excused.
struct PieceStatusPill: View {
  let status: Door.PieceStatus?

  var body: some View {
    if let status {
      let (ink, fill): (Color, Color) =
        switch status {
        case .missing: (Look.noticeText, Look.noticeBg)
        case .late: (Look.score2Text, Look.score2Bg)
        case .excused: (Look.text2, Look.surface2)
        }
      Text(status.words)
        .font(.system(size: Look.textSm, weight: .bold))
        .foregroundStyle(ink)
        .padding(.horizontal, Look.space2)
        .padding(.vertical, 2)
        .background(fill, in: .rect(cornerRadius: Look.radiusXs))
        .overlay {
          if status == .missing { RoundedRectangle(cornerRadius: Look.radiusXs).strokeBorder(Look.noticeEdge) }
        }
        .fixedSize()
    }
  }
}

/// A piece's score in its level's colour, with what stands under it. `gain` in its place: "+4% when it’s in".
struct PieceScoreShown: View {
  let score: Rules.PieceScore
  var gain = ""

  var body: some View {
    VStack(alignment: .trailing, spacing: 2) {
      if score.level > 0 {
        Text(score.main)
          .font(.system(size: Look.textXl, weight: .bold))
          .foregroundStyle(Look.markWords(score.level))
          .padding(.horizontal, Look.space2)
          .padding(.vertical, 1)
          .background(Look.markSoft(score.level), in: .rect(cornerRadius: 6))
      } else {
        let isQuiet = score.look == .quiet
        Text(score.main)
          .font(.system(size: isQuiet ? Look.textBase : Look.textXl, weight: isQuiet ? .medium : .bold))
          .foregroundStyle(score.look == .missing ? Look.noticeText : isQuiet ? Look.text2 : Look.text)
      }
      let under = gain.isEmpty ? score.under : gain
      if !under.isEmpty { Text(under).font(.system(size: Look.textSm)).foregroundStyle(Look.text2) }
    }
    .fixedSize()
    .accessibilityElement(children: .combine)
  }
}

/// The student's own words, as a quotation.
struct Bubble: View {
  let words: String

  var body: some View {
    Text(words)
      .font(.system(size: Look.textLg))
      .lineSpacing(4)
      .textSelection(.enabled)
      .fixedSize(horizontal: false, vertical: true)
      .padding(.horizontal, 14)
      .padding(.vertical, 10)
      .background(
        Look.bg,
        in: UnevenRoundedRectangle(
          topLeadingRadius: 4, bottomLeadingRadius: 14, bottomTrailingRadius: 14, topTrailingRadius: 14)
      )
      .frame(maxWidth: 560, alignment: .leading)
  }
}

/// A question, and what the student answered to it.
struct AnswerShown: View {
  let question: String
  let answer: String

  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      Text(question).font(.system(size: Look.textSm, weight: .semibold)).foregroundStyle(Look.text2)
        .fixedSize(horizontal: false, vertical: true)
      if answer.isEmpty { Text(Labels.noAnswer).foregroundStyle(Look.text2) } else { Bubble(words: answer) }
    }
  }
}

/// Whose words these are: "From Ana", or "Set by you".
struct Whose: View {
  let words: String
  var isYou = false

  var body: some View {
    Text(words)
      .font(.system(size: Look.textXs, weight: .bold))
      .foregroundStyle(isYou ? Look.text2 : Look.saidText)
      .padding(.horizontal, 6)
      .padding(.vertical, 1)
      .background(isYou ? Look.surface2 : Look.said, in: .rect(cornerRadius: Look.radiusXs))
      .fixedSize()
  }
}

/// A button that looks like a link, which goes somewhere in the app.
struct GoButton: View {
  let words: String
  let go: () -> Void

  init(_ words: String, _ go: @escaping () -> Void) { (self.words, self.go) = (words, go) }

  var body: some View {
    Button(words, action: go)
      .buttonStyle(.bare)
      .fontWeight(.semibold)
      .foregroundStyle(Look.link)
      .pointerStyle(.link)
  }
}

/// A heading of the page's own, at its level for VoiceOver.
struct PartTitle: View {
  let words: String
  let size: CGFloat
  let level: AccessibilityHeadingLevel

  init(_ words: String, size: CGFloat = Look.textXl, level: AccessibilityHeadingLevel = .h2) {
    (self.words, self.size, self.level) = (words, size, level)
  }

  var body: some View {
    Text(words)
      .font(.system(size: size, weight: .bold))
      .fixedSize(horizontal: false, vertical: true)
      .accessibilityAddTraits(.isHeader)
      .accessibilityHeading(level)
  }
}

/// What turns as its row opens.
struct RowArrow: View {
  let isOpen: Bool
  var sign = "›"
  var size = Look.textMd

  var body: some View {
    Text(sign)
      .font(.system(size: size))
      .foregroundStyle(Look.text3)
      .rotationEffect(.degrees(isOpen ? 90 : 0))
      .animation(Look.easeOut(Look.durationMicro), value: isOpen)
      .accessibilityHidden(true)
  }
}

/// A name beside what is chosen under it. VoiceOver has it from the choice.
struct QuietLabel: View {
  let words: String

  init(_ words: String) { self.words = words }

  var body: some View {
    Text(words)
      .font(.system(size: Look.textSm, weight: .semibold))
      .foregroundStyle(Look.text2)
      .fixedSize()
      .accessibilityHidden(true)
  }
}

/// The line at the foot of a tab.
struct PartFoot: View {
  let words: String
  var icon: String?

  var body: some View {
    HStack(spacing: Look.space1) {
      if let icon { Image(systemName: icon) }
      Text(words).multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
    }
    .font(.system(size: Look.textSm))
    .foregroundStyle(Look.text2)
    .frame(maxWidth: .infinity)
  }
}

/// The boxes on the panel: a thin edge, and what is in them cut to it.
struct Boxed: ViewModifier {
  var radius = Look.radius
  var fill = Color.clear

  func body(content: Content) -> some View {
    let shape = RoundedRectangle(cornerRadius: radius)
    content
      .background(fill)
      .clipShape(shape)
      .overlay { shape.strokeBorder(Look.border) }
  }
}

extension View {
  func boxed(_ radius: CGFloat = Look.radius, fill: Color = .clear) -> some View {
    modifier(Boxed(radius: radius, fill: fill))
  }
}

/// A part of a bar filled to a level.
struct FilledTrack: View {
  /// In percent.
  let fill: Double
  let level: Double
  let height: CGFloat

  var body: some View {
    GeometryReader { room in
      Look.segTrack.overlay(alignment: .leading) {
        (level == 0 ? Look.text3 : Look.mark(level)).frame(width: room.size.width * fill / 100)
      }
    }
    .frame(height: height)
    .clipShape(.rect(cornerRadius: height / 4))
  }
}

/// A table as wide as the page where it fits. In a narrower one it scrolls sideways.
struct Sideways<Table: View>: View {
  let least: CGFloat
  @ViewBuilder let table: Table
  @State private var width: CGFloat = 0

  var body: some View {
    ScrollView(.horizontal) { table.frame(minWidth: max(least, width)) }
      .scrollBounceBehavior(.basedOnSize, axes: .horizontal)
      .onGeometryChange(for: CGFloat.self) {
        $0.size.width
      } action: {
        width = $0
      }
  }
}

/// Names and what they are, in a box: each on a line of its own.
struct FactsBox<Value: View>: View {
  let names: [String]
  let width: CGFloat
  @ViewBuilder let value: (Int) -> Value

  var body: some View {
    VStack(spacing: 0) {
      ForEach(names.indices, id: \.self) { at in
        if at > 0 { Look.border.frame(height: 1) }
        HStack(alignment: .firstTextBaseline, spacing: Look.space4) {
          Text(names[at])
            .font(.system(size: Look.textSm, weight: .semibold))
            .foregroundStyle(Look.text2)
            .frame(width: width, alignment: .leading)
          value(at).frame(maxWidth: .infinity, alignment: .leading)
        }
        .padding(.horizontal, Look.space4)
        .padding(.vertical, 10)
        .accessibilityElement(children: .combine)
      }
    }
    .boxed(fill: Look.surface)
  }
}
