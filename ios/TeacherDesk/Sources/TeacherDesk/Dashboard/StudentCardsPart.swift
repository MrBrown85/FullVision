import SwiftUI
import TeacherKit

private typealias Labels = Rules.DashboardLabels

/// A card for each student (features/dashboard/web/StudentCards.tsx).
struct StudentCardsPart: View {
  let cards: Rules.StudentCards
  let columns: Int
  let isDimming: Bool
  let page: DashboardModel
  @Environment(\.accessibilityReduceMotion) private var isStill
  /// How many are drawn. They are under the row that fills the window, so the first ones come with the page and the rest a
  /// row at a time just after: all thirty at once held the page back.
  @State private var drawn = 8

  var body: some View {
    // They slide to their new places after a sort, or are there at once with Reduce Motion.
    CardsLayout(columns: columns) {
      ForEach(cards.cards.prefix(drawn)) { card in
        StudentCard(card: card, areBars: cards.areBars, page: page)
          .opacity(isDimming && !card.flagged ? 0.35 : 1)
      }
    }
    .animation(isStill ? nil : .easeOut(duration: 0.25), value: cards.cards.map(\.id))
    .animation(.easeOut(duration: 0.15).delay(isDimming ? 0.12 : 0), value: isDimming)
    .task(id: cards.cards.isEmpty) {
      while !Task.isCancelled, drawn < cards.cards.count {
        try? await Task.sleep(for: .milliseconds(8))
        drawn += columns
      }
      if !Task.isCancelled, !cards.cards.isEmpty { drawn = .max }
    }
  }
}

/// Equal columns, and every card of a row as tall as its tallest. Not lazy: VoiceOver would have only the cards that are made.
private struct CardsLayout: Layout {
  private static let gap = Look.space3
  let columns: Int

  /// Where the cards go at the width last asked about, so placing them does not measure every card again. SwiftUI makes it
  /// again when a card changes.
  struct Cache {
    var width: CGFloat?
    var columns = 0
    var boxes: [CGRect] = []
  }

  func makeCache(subviews: Subviews) -> Cache { Cache() }

  private func boxes(_ cards: Subviews, across width: CGFloat, _ cache: inout Cache) -> [CGRect] {
    if cache.width != width || cache.columns != columns {
      cache = Cache(width: width, columns: columns, boxes: boxes(cards, across: width))
    }
    return cache.boxes
  }

  private func boxes(_ cards: Subviews, across width: CGFloat) -> [CGRect] {
    let each = max(0, (width - Self.gap * CGFloat(columns - 1)) / CGFloat(columns))
    var top: CGFloat = 0
    return stride(from: 0, to: cards.count, by: columns).flatMap { start -> [CGRect] in
      let row = start..<min(cards.count, start + columns)
      let tall = row.map { cards[$0].sizeThatFits(ProposedViewSize(width: each, height: nil)).height }.max() ?? 0
      defer { top += tall + Self.gap }
      return row.map { CGRect(x: CGFloat($0 - start) * (each + Self.gap), y: top, width: each, height: tall) }
    }
  }

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout Cache) -> CGSize {
    let width = proposal.replacingUnspecifiedDimensions(by: CGSize(width: 800, height: 0)).width
    return CGSize(width: width, height: boxes(subviews, across: width, &cache).last?.maxY ?? 0)
  }

  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout Cache) {
    for (card, box) in zip(subviews, boxes(subviews, across: bounds.width, &cache)) {
      card.place(
        at: CGPoint(x: bounds.minX + box.minX, y: bounds.minY + box.minY), proposal: ProposedViewSize(box.size))
    }
  }
}

private struct StudentCard: View {
  let card: Rules.PupilCard
  let areBars: Bool
  let page: DashboardModel
  @State private var isOver = false

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      head
      ChipStrip(chips: card.chips, areBars: areBars) { page.openStudent(card.id, tab: .comps) }
        .padding(EdgeInsets(top: 2, leading: Look.space3, bottom: 10, trailing: Look.space3))
      Spacer(minLength: 0)
      CardFoot(card: card, page: page)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .contentShape(.rect(cornerRadius: Look.radius))
    // A press anywhere on the card is a press on its name. What has a use of its own takes its own.
    .onTapGesture { page.openStudent(card.id) }
    .overlay(alignment: .leading) { if card.flagged { Look.priority.frame(width: 4).allowsHitTesting(false) } }
    .clipShape(.rect(cornerRadius: Look.radius))
    .modifier(Paper(isPressable: true))
    .shadow(color: .black.opacity(isOver ? 0.08 : 0), radius: 6, y: 3)
    .onHover { isOver = $0 }
    .accessibilityElement(children: .contain)
  }

  private var head: some View {
    HStack(spacing: 10) {
      Initials(initials: card.initials, colour: card.colour)
      HStack(spacing: 3) {
        Button {
          page.openStudent(card.id)
        } label: {
          Text(card.name)
            .font(.system(size: Look.textMd, weight: .semibold))
            .lineLimit(2)
            .multilineTextAlignment(.leading)
        }
        .buttonStyle(.plain)
        .help(card.name)
        .accessibilityAddTraits(.isLink)
        .padding(.trailing, 3)
        ForEach(card.designations, id: \.code) { says in
          tag(
            says.code, ink: says.isLowIncidence ? Look.score1Text : Look.link,
            fill: says.isLowIncidence ? Look.priorityLight : Look.activeLight
          )
          .help(says.words)
        }
        if card.designations.contains(where: \.needsIep) {
          tag("IEP", ink: Look.noticeText, fill: Look.iepBadge.opacity(0.12))
        }
        if card.designations.contains(where: \.isModified) {
          tag("MOD", ink: Look.modBadge.mix(with: Look.text, by: 0.25, in: .device), fill: Look.modBadge.opacity(0.12))
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      Text("\(card.shape) \(card.grade)".trimmingCharacters(in: .whitespaces))
        .font(.system(size: Look.textSm, weight: .semibold))
        .monospacedDigit()
        .foregroundStyle(Look.scoreWords(card.level, none: Look.text2))
        .padding(.horizontal, Look.space2)
        .padding(.vertical, 2)
        .background(Look.scoreBg(card.level), in: .rect(cornerRadius: Look.radiusXs))
        .fixedSize()
        .help(card.word)
        .accessibilityLabel(card.spokenGrade)
      trend
    }
    .padding(EdgeInsets(top: Look.space3, leading: Look.space3, bottom: 10, trailing: Look.space3))
  }

  private var trend: some View {
    let (arrow, ink) =
      switch card.trend {
      case .rising: ("↑", Look.score3)
      case .falling: ("↓", Look.score1)
      case .steady: ("→", Look.text3)
      }
    return Text(arrow)
      .font(.system(size: Look.textMd))
      .foregroundStyle(ink)
      .fixedSize()
      .help(card.trendWords)
      .accessibilityLabel(card.trendWords)
  }

  private func tag(_ words: String, ink: Color, fill: Color) -> some View {
    Text(words)
      .font(.system(size: Look.text2xs, weight: .bold))
      .foregroundStyle(ink)
      .padding(.horizontal, 5)
      .padding(.vertical, 1)
      .background(fill, in: .rect(cornerRadius: Look.radiusXs))
      .fixedSize()
  }
}

/// A chip for each competency or folder, or a thin bar for each when there are many. All open Competencies.
private struct ChipStrip: View {
  private static let gap: CGFloat = 3
  let chips: [Rules.ColumnChip]
  let areBars: Bool
  let open: () -> Void
  @State private var over: Int?

  var body: some View {
    HStack(spacing: Self.gap) {
      ForEach(chips, id: \.key) { chip in
        let (back, words) = ink(chip.level)
        Button(action: open) {
          Text(areBars ? "" : chip.code)
            .font(.system(size: Look.textXs, weight: .semibold))
            .lineLimit(1)
            .foregroundStyle(words)
            .frame(maxWidth: .infinity)
            .frame(height: areBars ? 6 : 14)
            .background(back, in: .rect(cornerRadius: areBars ? 2 : 3))
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityLabel("\(chip.lines.first ?? ""): \(chip.lines.dropFirst().joined(separator: ". "))")
      }
    }
    .background {
      GeometryReader { room in
        RestingCard(at: over.map { box($0, across: room.size.width) }) { if let over { tip(chips[over]) } }
          .onChange(of: chips.count) { over = nil }
      }
    }
    .modifier(HoverAcross(count: chips.count, gap: Self.gap, over: $over))
  }

  private func box(_ index: Int, across width: CGFloat) -> CGRect {
    let each = (width + Self.gap) / CGFloat(max(1, chips.count))
    return CGRect(x: CGFloat(index) * each, y: 0, width: each - Self.gap, height: areBars ? 6 : 14)
  }

  /// A level's own colour, and words that read on it.
  private func ink(_ level: Double) -> (Color, Color) {
    switch level {
    case 1: (Look.score1, Look.onMark)
    case 2: (Look.score2, Look.obsNoteOn)
    case 3: (Look.score3, Look.onMark)
    case 4: (Look.score4, Look.onMark)
    default: (Look.dividerMedium, Look.text2)
    }
  }

  private func tip(_ chip: Rules.ColumnChip) -> some View {
    VStack(alignment: .leading, spacing: 3) {
      ForEach(Array(chip.lines.enumerated()), id: \.offset) { index, line in
        Text(line).font(
          .system(size: index == 0 ? Look.textXs : Look.textSm, weight: index == 0 ? .semibold : .regular))
      }
    }
    .modifier(RestingPaper())
  }
}

/// Which of several equal parts side by side the pointer is on.
private struct HoverAcross: ViewModifier {
  let count: Int
  let gap: CGFloat
  @Binding var over: Int?
  @State private var width: CGFloat = 1

  func body(content: Content) -> some View {
    content
      .onGeometryChange(for: CGFloat.self) {
        $0.size.width
      } action: {
        width = $0
      }
      .onContinuousHover { place in
        guard case .active(let point) = place, count > 0 else { return over = nil }
        let index = Int(point.x / ((width + gap) / CGFloat(count)))
        over = (0..<count).contains(index) ? index : nil
      }
  }
}

/// The flag, when they were last observed, and what is missing.
private struct CardFoot: View {
  let card: Rules.PupilCard
  let page: DashboardModel
  @State private var isOverFlag = false

  var body: some View {
    HStack(spacing: 6) {
      flag
      Button {
        page.openStudent(card.id, tab: .evidence)
      } label: {
        observed.contentShape(.rect)
      }
      .buttonStyle(.plain)
      Spacer(minLength: 0)
      if card.missing > 0 {
        Text("⚠︎\(Int(card.missing))").fontWeight(.semibold).foregroundStyle(Look.score1Text).fixedSize()
          .help(card.missingWords)
          .accessibilityLabel(card.missingWords)
      }
      if card.notAssessed > 0 {
        Text("\(Int(card.notAssessed)) not assessed").fontWeight(.semibold).foregroundStyle(Look.text2).fixedSize()
          .help(card.notAssessedWords)
          .accessibilityLabel(card.notAssessedWords)
      }
    }
    .font(.system(size: Look.textXs))
    .foregroundStyle(Look.text3)
    .padding(EdgeInsets(top: 0, leading: Look.space2, bottom: 10, trailing: Look.space3))
  }

  private var flag: some View {
    let words = card.flagged ? Labels.unflag : Labels.flag
    return Button {
      Task { [door = page.desk.door] in
        try? await door.setFlagged(page.classId, studentId: card.id, flagged: !card.flagged)
      }
    } label: {
      Image(systemName: card.flagged ? "flag.fill" : "flag")
        .font(.system(size: 12))
        .foregroundStyle(card.flagged ? Look.priority : isOverFlag ? Look.text2 : Look.text3)
        .frame(width: 22, height: 22)
        .background(isOverFlag ? Look.overlayHover : .clear, in: .rect(cornerRadius: Look.radiusXs))
        .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .onHover { isOverFlag = $0 }
    .help(words)
    .accessibilityLabel("\(words): \(card.name)")
    .accessibilityAddTraits(card.flagged ? .isSelected : [])
  }

  /// On a card too narrow for all of it the count goes first, and "Last observed 12 days ago" stays whole.
  private var observed: some View {
    ViewThatFits(in: .horizontal) {
      HStack(spacing: 5) {
        dots
        when.fixedSize()
        Text(card.observed.count).fixedSize()
      }
      HStack(spacing: 5) {
        dots
        when.fixedSize()
      }
      when
    }
  }

  private var when: some View {
    Text(card.observed.words)
      .fontWeight(card.observed.isOld ? .semibold : .regular)
      .foregroundStyle(card.observed.isOld ? Look.score2Dark : Look.text3)
      .lineLimit(1)
  }

  @ViewBuilder private var dots: some View {
    if !card.observed.types.isEmpty {
      HStack(spacing: 3) {
        ForEach(Array(card.observed.types.enumerated()), id: \.offset) { dot($0.element) }
      }
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(card.observed.spokenTypes)
    }
  }

  private func dot(_ type: Rules.ObservationType?) -> some View {
    let (fill, edge): (Color, Color) =
      switch type {
      case .strength: (Look.score3, .clear)
      case .growth: (Look.active, .clear)
      case .concern: (Look.score2, .clear)
      case .note: (Look.obsNote, Look.obsNoteEdge)
      case nil: (Look.surface, Look.text3)
      }
    return Circle().fill(fill).overlay { Circle().strokeBorder(edge, lineWidth: type == nil ? 1.5 : 1) }
      .frame(width: 7, height: 7)
  }
}
