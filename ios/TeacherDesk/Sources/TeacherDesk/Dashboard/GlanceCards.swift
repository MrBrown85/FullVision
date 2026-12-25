import SwiftUI
import TeacherKit

private typealias Labels = Rules.DashboardLabels

/// Class Average, To Grade, Missing and Late, and Next Report, side by side. In a narrow window they are two across, and
/// three have the first on a line of its own. A short window gives each two lines.
struct GlanceCards: View {
  let shown: Rules.Dashboard
  let model: DashboardModel
  let isNarrow: Bool
  let isShort: Bool

  var body: some View {
    GlanceLayout(isNarrow: isNarrow) {
      average
      if let says = shown.toGrade { WorkCard(says: says, model: model, isShort: isShort) }
      missing
      ReportCard(says: shown.nextReport, isShort: isShort) { model.openWriteComments() }
    }
    // The names on a bar can run past their card, over the row under it.
    .zIndex(1)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.glance)
  }

  private var average: some View {
    let says = shown.average
    return CardButton(
      title: Labels.classAverage, value: says.value, word: says.word, level: says.level, change: says.change,
      bands: says.bands, notes: says.notes, spoken: says.spoken, isShort: isShort
    ) {
      model.openGradebook()
    }
    .modifier(Paper(isPressable: true))
  }

  private var missing: some View {
    let says = shown.missingLate
    return CardButton(
      title: Labels.missingAndLate, value: says.value, notes: says.notes, spoken: says.spoken, isShort: isShort
    ) {
      model.openMissing()
    }
    .modifier(Paper(isPressable: true))
  }
}

/// The first card is wider than the rest, and those of one row are as tall as its tallest.
private struct GlanceLayout: Layout {
  private static let gap = Look.space3
  private static let first: CGFloat = 1.45
  let isNarrow: Bool

  private func rows(_ count: Int) -> [Range<Int>] {
    guard isNarrow else { return [0..<count] }
    let alone = count % 2
    return (alone == 1 ? [0..<1] : []) + stride(from: alone, to: count, by: 2).map { $0..<($0 + 2) }
  }

  private func boxes(_ cards: Subviews, across width: CGFloat) -> [CGRect] {
    var top: CGFloat = 0
    return rows(cards.count).flatMap { row -> [CGRect] in
      let shares = row.map { !isNarrow && $0 == 0 ? Self.first : 1 }
      let each = (width - Self.gap * CGFloat(row.count - 1)) / shares.reduce(0, +)
      let widths = shares.map { max(0, $0 * each) }
      let tallest = zip(row, widths).map { cards[$0].sizeThatFits(ProposedViewSize(width: $1, height: nil)).height }
        .max()
      var left: CGFloat = 0
      let made = widths.map { width in
        defer { left += width + Self.gap }
        return CGRect(x: left, y: top, width: width, height: tallest ?? 0)
      }
      top += (tallest ?? 0) + Self.gap
      return made
    }
  }

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let width = proposal.replacingUnspecifiedDimensions(by: CGSize(width: 800, height: 0)).width
    return CGSize(width: width, height: boxes(subviews, across: width).map(\.maxY).max() ?? 0)
  }

  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
    for (card, box) in zip(subviews, boxes(subviews, across: bounds.width)) {
      card.place(
        at: CGPoint(x: bounds.minX + box.minX, y: bounds.minY + box.minY), proposal: ProposedViewSize(box.size))
    }
  }
}

/// A number that opens its page.
struct CardButton: View {
  let title: String
  let value: String
  var word = ""
  var level = 0.0
  var change: Rules.GradeChange?
  var bands: [Rules.BandShown] = []
  let notes: [Rules.CardNote]
  /// What VoiceOver says in place of all it shows. '' when it reads as it stands.
  let spoken: String
  let isShort: Bool
  let press: () -> Void

  var body: some View {
    Button(action: press) {
      CardLines(title: title, isPressable: true, isShort: isShort) {
        value(of: Text(value))
      } bar: {
        if !bands.isEmpty { BandsBar(bands: bands) }
      } notes: {
        if !notes.isEmpty { Text(line) } else if !bands.isEmpty { Text(counts) }
      }
      .contentShape([.interaction, .focusEffect], .rect(cornerRadius: Look.radius))
    }
    .buttonStyle(.plain)
    .accessibilityLabel(Text(spoken), isEnabled: !spoken.isEmpty)
  }

  private func value(of number: Text) -> some View {
    HStack(alignment: .firstTextBaseline, spacing: Look.space2) {
      number.font(.system(size: isShort ? Look.textLg : 30, weight: .bold)).monospacedDigit().tracking(-0.3)
      if !word.isEmpty {
        Text(word)
          .font(.system(size: isShort ? Look.textSm : Look.textMd, weight: .semibold))
          .foregroundStyle(Look.scoreWords(level))
      }
      if let change, !isShort {
        Spacer(minLength: 0)
        Text("\(change.text) Since \(change.since)")
          .font(.system(size: Look.textSm, weight: .semibold))
          .foregroundStyle(change.isUp ? Look.score3Text : Look.score1Text)
      }
    }
    .lineLimit(1)
    .minimumScaleFactor(0.7)
  }

  private var size: CGFloat { isShort ? Look.textSm : 13.5 }

  /// "4 Not Returned · Oldest 11 Days". It breaks between its parts, never inside one.
  private var line: AttributedString {
    joined(notes) { note in
      var words = AttributedString(notes.count > 1 ? note.words.replacing(" ", with: "\u{A0}") : note.words)
      if note.isOld {
        words.font = .system(size: size, weight: .semibold)
        words.foregroundColor = Look.noticeText
      }
      return note.count.map { bold($0) + words } ?? words
    }
  }

  /// "5 Proficient · 3 Extending"
  private var counts: AttributedString {
    joined(bands) { bold(Double($0.students.count)) + AttributedString($0.name.replacing(" ", with: "\u{A0}")) }
  }

  private func joined<Part>(_ parts: [Part], _ words: (Part) -> AttributedString) -> AttributedString {
    parts.reduce(into: AttributedString()) { line, part in
      if !line.characters.isEmpty { line += AttributedString(" · ") }
      line += words(part)
    }
  }

  private func bold(_ count: Double) -> AttributedString {
    var number = AttributedString("\(Int(count))\u{A0}")
    number.font = .system(size: size, weight: .bold).monospacedDigit()
    return number
  }
}

/// How many are at each level. Resting on a part of it lists its students.
private struct BandsBar: View {
  private static let gap: CGFloat = 2
  let bands: [Rules.BandShown]
  @State private var over: Int?

  var body: some View {
    GeometryReader { room in
      let boxes = boxes(across: room.size.width)
      ZStack(alignment: .topLeading) {
        ForEach(Array(zip(bands, boxes).enumerated()), id: \.offset) { index, part in
          UnevenRoundedRectangle(cornerRadii: corners(index))
            .fill(Look.level(part.0.level, none: Look.score1))
            .frame(width: part.1.width, height: part.1.height)
            .offset(x: part.1.minX)
        }
      }
      .contentShape(.rect.inset(by: -5))
      .onContinuousHover { place in
        guard case .active(let point) = place else { return over = nil }
        over = boxes.firstIndex { point.x <= $0.maxX + Self.gap }
      }
      // Under the whole bar, so they are inside the card wherever their part is.
      .overlay(alignment: .topLeading) {
        if let over, bands.indices.contains(over) {
          names(bands[over]).fixedSize(horizontal: false, vertical: true).offset(y: 14).allowsHitTesting(false)
        }
      }
    }
    .frame(height: 6)
    .accessibilityHidden(true)
  }

  private func boxes(across width: CGFloat) -> [CGRect] {
    let room = max(0, width - Self.gap * CGFloat(bands.count - 1))
    let each = room / CGFloat(max(1, bands.reduce(0) { $0 + $1.students.count }))
    var left: CGFloat = 0
    return bands.map { band in
      defer { left += each * CGFloat(band.students.count) + Self.gap }
      return CGRect(x: left, y: 0, width: each * CGFloat(band.students.count), height: 6)
    }
  }

  private func corners(_ index: Int) -> RectangleCornerRadii {
    let (left, right): (CGFloat, CGFloat) = (index == 0 ? 3 : 2, index == bands.count - 1 ? 3 : 2)
    return RectangleCornerRadii(topLeading: left, bottomLeading: left, bottomTrailing: right, topTrailing: right)
  }

  private func names(_ band: Rules.BandShown) -> some View {
    VStack(alignment: .leading, spacing: 3) {
      Text(band.name).font(.system(size: Look.textXs, weight: .semibold)).foregroundStyle(Look.text3)
      ForEach(Array(band.students.enumerated()), id: \.offset) { Text($0.element) }
    }
    .modifier(RestingPaper())
    .shaded(Look.shadowMd)
  }
}

/// A card's title, its number, a bar and a line of notes, on lines that match the cards beside it.
struct CardLines<Value: View, Bar: View, Notes: View>: View {
  let title: String
  var isPressable = false
  let isShort: Bool
  @ViewBuilder let value: Value
  @ViewBuilder let bar: Bar
  @ViewBuilder let notes: Notes
  @State private var isOver = false
  @Environment(\.accessibilityReduceMotion) private var isStill

  var body: some View {
    VStack(alignment: .leading, spacing: isShort ? Look.space1 : 0) {
      HStack(spacing: Look.space1) {
        Text(title).font(.system(size: isShort ? Look.textSm : Look.textBase, weight: .semibold))
        if isPressable {
          Image(systemName: "chevron.right")
            .font(.system(size: 11, weight: .semibold))
            .opacity(0.55)
            .offset(x: isOver && !isStill ? 2 : 0)
            .animation(Look.easeOut(Look.durationFast), value: isOver)
            .accessibilityHidden(true)
        }
      }
      .frame(height: 20)
      if isShort {
        HStack(spacing: Look.space2) {
          value.layoutPriority(1)
          noted
        }
        .frame(height: 24)
      } else {
        value.frame(maxWidth: .infinity, minHeight: 40, maxHeight: 40, alignment: .bottomLeading)
        // There with no bar in it too, so the notes line up across the cards.
        ZStack { bar }.frame(maxWidth: .infinity, minHeight: 16, maxHeight: 16).zIndex(1)
        noted.frame(height: 20)
      }
    }
    .multilineTextAlignment(.leading)
    .padding(.horizontal, isShort ? Look.space4 : Look.space5)
    .padding(.vertical, isShort ? Look.space2 : Look.space4)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .contentShape(.rect)
    .onHover { isOver = $0 }
  }

  private var noted: some View {
    ZStack(alignment: .leading) { notes }.font(.system(size: isShort ? Look.textSm : 13.5)).lineLimit(1)
  }
}

/// The next report: how many of its comments are approved, and when it ends. It opens Write Comments.
private struct ReportCard: View {
  let says: Rules.NextReportCard
  let isShort: Bool
  let press: () -> Void

  var body: some View {
    Button(action: press) {
      CardLines(title: Labels.nextReport, isPressable: true, isShort: isShort) {
        HStack(alignment: .firstTextBaseline, spacing: Look.space2) {
          Text(says.value).font(.system(size: isShort ? Look.textLg : 30, weight: .bold)).monospacedDigit()
          Text(says.after).font(.system(size: isShort ? Look.textSm : Look.textMd, weight: .semibold))
        }
        .lineLimit(1)
      } bar: {
        GeometryReader { room in
          Capsule().fill(Look.dividerSubtle)
          Capsule().fill(Look.activeFill).frame(width: room.size.width * says.fill / 100)
        }
        .frame(height: 6)
      } notes: {
        Text(ends)
      }
      .contentShape([.interaction, .focusEffect], .rect(cornerRadius: Look.radius))
    }
    .buttonStyle(.plain)
    .accessibilityLabel(says.spoken)
    .modifier(Paper(isPressable: true))
  }

  /// "Report 2 · ends Wed, Jun 30". A short window keeps the date.
  private var ends: AttributedString {
    var name = AttributedString(says.name + (says.day.isEmpty ? "" : " · "))
    name.font = .system(size: isShort ? Look.textSm : 13.5, weight: .bold)
    let day = AttributedString(says.ends + (isShort ? "" : says.weekday) + says.day)
    return isShort && !says.day.isEmpty ? day : name + day
  }
}

extension Look {
  /// A level's words on today's Dashboard (teacher/dash-overview.ts), which are not the Gradebook's.
  static func scoreWords(_ level: Double, none: Color = text) -> Color {
    switch level {
    case 1: score1Text
    case 2: score2Text
    case 3: score3Text
    case 4: score4Text
    default: none
    }
  }
  static func scoreBg(_ level: Double) -> Color {
    switch level {
    case 1: score1Bg
    case 2: score2Bg
    case 3: score3Bg
    case 4: score4Bg
    default: .clear
    }
  }
}
