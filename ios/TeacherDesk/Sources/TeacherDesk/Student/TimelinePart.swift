import SwiftUI
import TeacherKit

private typealias Labels = Rules.StudentLabels

/// Every note the student has, along the year (features/student/web/Timeline.tsx). It keeps its height with none, so the
/// first one added moves nothing.
struct TimelinePart: View {
  let timeline: Rules.Timeline?
  let go: (Door.ObservationId) -> Void
  /// The mark pointed at, or the one the arrow keys are on.
  @State private var at: String?
  @FocusState private var hasKeyboard: Bool

  private static let height: CGFloat = 112
  /// The axis is this far from its foot, where the names go.
  private static let axis: CGFloat = 24
  /// The gaps start this far down, under the word on today's line.
  private static let word: CGFloat = 18
  /// Marks past this many on one day sit on the last.
  private static let highest = 3.0

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      HStack(alignment: .firstTextBaseline, spacing: Look.space3) {
        PartTitle(Labels.allTime, size: Look.textLg, level: .h3).foregroundStyle(Look.text)
        Text(timeline?.range ?? Labels.noObservationsYet)
        Spacer(minLength: 0)
        Text(timeline?.gaps.last?.full ?? "")
      }
      .font(.system(size: Look.textSm))
      .foregroundStyle(Look.text2)
      VStack(alignment: .leading, spacing: Look.space2) {
        GeometryReader { track(in: $0.size.width) }.frame(height: Self.height)
        if timeline != nil { key }
        if let dates = timeline?.dates, !dates.isEmpty {
          Text(dates).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
        }
      }
      .padding(.horizontal, Look.space6)
      .padding(.vertical, Look.space3)
      .frame(maxWidth: .infinity, alignment: .leading)
      .overlay { RoundedRectangle(cornerRadius: Look.radius).strokeBorder(Look.border) }
    }
  }

  private func track(in width: CGFloat) -> some View {
    ZStack(alignment: .topLeading) {
      ForEach(timeline?.gaps ?? [], id: \.from) { gap in
        Text(gap.words)
          .font(.system(size: Look.textXs))
          .foregroundStyle(Look.noticeText)
          .lineLimit(1)
          .frame(
            width: max(width * (gap.to - gap.from), 0), height: Self.height - Self.axis - Self.word, alignment: .top
          )
          .background(Look.noticeBg)
          .clipped()
          .help(gap.full)
          .offset(x: width * gap.from, y: Self.word)
      }
      Look.border.frame(height: 2).offset(y: Self.height - Self.axis - 2)
      ForEach(timeline?.ticks ?? [], id: \.at) { tick in
        Look.border2.frame(width: 1, height: 8).offset(x: width * tick.at, y: Self.height - 26)
        Text(tick.name)
          .font(.system(size: Look.textXs))
          .foregroundStyle(Look.text2)
          .fixedSize()
          .position(x: width * tick.at, y: Self.height - 8)
          .accessibilityHidden(true)
      }
      if let timeline { today.offset(x: width * timeline.today) }
      ForEach(timeline?.marks ?? [], id: \.key) { mark($0, width) }
    }
    .overlay(alignment: .topLeading) { tip(width) }
    .contentShape(.rect)
    .focusable(timeline != nil)
    .focused($hasKeyboard)
    .focusEffectDisabled()
    .overlay { if hasKeyboard { RoundedRectangle(cornerRadius: 4).stroke(Look.active, lineWidth: 2).padding(-4) } }
    .onKeyPress(.leftArrow) { step(-1) }
    .onKeyPress(.rightArrow) { step(1) }
    .onKeyPress(keys: [.return, .space]) { _ in press() }
    .onKeyPress(.escape) {
      guard at != nil else { return .ignored }
      at = nil
      return .handled
    }
    .onChange(of: hasKeyboard) { if !hasKeyboard { at = nil } }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(timeline.map { "\(Labels.timeline), \($0.range)" } ?? Labels.timeline)
  }

  private var today: some View {
    Look.active.frame(width: 2, height: Self.height - Self.axis)
      .overlay(alignment: .topLeading) {
        Text(Labels.today)
          .font(.system(size: Look.textXs))
          .foregroundStyle(Look.link)
          .frame(height: 16)
          .fixedSize()
          .alignmentGuide(.leading) { $0.width + 4 }
          .accessibilityHidden(true)
      }
  }

  private func place(_ mark: Rules.TimelineMark, _ width: CGFloat) -> CGPoint {
    CGPoint(x: width * mark.at, y: Self.height - 25 - min(mark.stack, Self.highest) * 16)
  }

  private func mark(_ mark: Rules.TimelineMark, _ width: CGFloat) -> some View {
    let shape = RoundedRectangle(cornerRadius: mark.isLinked ? 3 : 7)
    return Button {
      go(mark.id)
    } label: {
      shape.fill(NoteDot.colour(mark.type))
        .stroke(Look.surface, lineWidth: 2)
        .frame(width: 14, height: 14)
        .scaleEffect(at == mark.key ? 1.25 : 1)
        .contentShape(.rect.inset(by: -4))
    }
    .buttonStyle(.bare)
    .focusable(false)
    .position(place(mark, width))
    .onHover { isOver in
      if isOver { at = mark.key } else if at == mark.key { at = nil }
    }
    .accessibilityLabel(mark.said)
  }

  /// Its day, type and first line. A private one says no words until it is shown.
  @ViewBuilder private func tip(_ width: CGFloat) -> some View {
    if let mark = timeline?.marks.first(where: { $0.key == at }) {
      let place = place(mark, width)
      let wide: CGFloat = 280
      Text(mark.said)
        .fixedSize(horizontal: false, vertical: true)
        .modifier(TipLook())
        .frame(width: wide)
        .alignmentGuide(.top) { $0.height - place.y + 14 }
        .offset(x: min(max(place.x - wide / 2, 0), max(width - wide, 0)))
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
  }

  private func step(_ by: Int) -> KeyPress.Result {
    guard let marks = timeline?.marks, !marks.isEmpty else { return .ignored }
    let now = marks.firstIndex { $0.key == at }
    let next = now.map { $0 + by } ?? (by > 0 ? 0 : marks.count - 1)
    guard marks.indices.contains(next) else { return .handled }
    at = marks[next].key
    AccessibilityNotification.Announcement(marks[next].said).post()
    return .handled
  }

  private func press() -> KeyPress.Result {
    guard let mark = timeline?.marks.first(where: { $0.key == at }) else { return .ignored }
    go(mark.id)
    return .handled
  }

  private var key: some View {
    Wrapping(across: Look.space4, down: Look.space1) {
      ForEach([Door.ObservationType.strength, .growth, .concern, .note], id: \.self) { type in
        said(type.rawValue.capitalized) { Circle().fill(NoteDot.colour(type)) }
      }
      said(Labels.noType) { Circle().fill(Look.text3) }
      said(Labels.assessment) { RoundedRectangle(cornerRadius: 3).fill(Look.text3) }
      said(Labels.longGap) { Look.noticeBg }
    }
    .font(.system(size: Look.textXs))
    .foregroundStyle(Look.text2)
    .accessibilityHidden(true)
  }

  private func said(_ words: String, @ViewBuilder _ mark: () -> some View) -> some View {
    HStack(spacing: 6) {
      mark().frame(width: 10, height: 10)
      Text(words)
    }
  }
}
