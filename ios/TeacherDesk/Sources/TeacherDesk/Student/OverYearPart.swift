import SwiftUI
import TeacherKit

private typealias Labels = Rules.StudentLabels

/// The grade on each day work counted, to today (features/student/web/OverYear.tsx). Where each point goes is the page
/// rules' own, from 0 to 100 across and down.
struct OverYearPart: View {
  let chart: Rules.YearChart?
  let competencies: Rules.YourCompetencies?
  @Binding var pointed: Pointed?
  let showPiece: (Door.AssessmentId) -> Void

  private static let height: CGFloat = 180

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      PartTitle(Labels.overYear, size: Look.textSm, level: .h3).foregroundStyle(Look.text2)
      if let chart {
        HStack(alignment: .top, spacing: Look.space3) {
          names(chart)
          VStack(spacing: 0) {
            GeometryReader { area(chart, in: $0.size) }.frame(height: Self.height)
            GeometryReader { room in
              ForEach(chart.months, id: \.name) { month in
                Text(month.name).position(x: room.size.width * month.across / 100, y: 14).fixedSize()
              }
            }
            .frame(height: 22)
            .accessibilityHidden(true)
          }
        }
        .font(.system(size: Look.textXs))
        .foregroundStyle(Look.text2)
      } else {
        Text(Labels.noAssessedWork).foregroundStyle(Look.text2)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.yourGradeOverYear)
  }

  /// As wide as the widest.
  private func names(_ chart: Rules.YearChart) -> some View {
    VStack(alignment: .trailing, spacing: 0) { ForEach(chart.lines, id: \.name) { Text($0.name).frame(height: 0) } }
      .hidden()
      .frame(minWidth: 28, minHeight: Self.height, alignment: .trailing)
      .overlay(alignment: .topTrailing) {
        ForEach(chart.lines, id: \.name) { line in
          Text(line.name).fixedSize().frame(maxWidth: .infinity, alignment: .trailing).frame(height: 14).offset(
            y: Self.height * line.down / 100 - 7)
        }
      }
      .accessibilityHidden(true)
  }

  private func area(_ chart: Rules.YearChart, in size: CGSize) -> some View {
    ZStack(alignment: .topLeading) {
      lines(chart, size)
      ForEach(chart.points, id: \.day) { point in
        let isLast = point.day == chart.points.last?.day
        YearDay(point: point, size: size, isLast: isLast, isLit: isLit(point), pointed: $pointed, show: showPiece)
      }
      if let ahead = chart.ahead, let last = chart.points.last {
        Circle()
          .fill(Look.surface)
          .strokeBorder(Look.text2, lineWidth: 2)
          .frame(width: 12, height: 12)
          .position(at(last.across, ahead.down, size))
          .help(ahead.words)
          .accessibilityElement()
          .accessibilityLabel(ahead.words)
      }
    }
    // Over it all, and no part of its size.
    .overlay(alignment: .topLeading) {
      if case .day(let day) = pointed, let point = chart.points.first(where: { $0.day == day }) {
        YearTip(point: point, size: size)
      }
    }
  }

  private func at(_ across: Double, _ down: Double, _ size: CGSize) -> CGPoint {
    CGPoint(x: size.width * across / 100, y: size.height * down / 100)
  }

  private func lines(_ chart: Rules.YearChart, _ size: CGSize) -> some View {
    let points = chart.points.map { at($0.across, $0.down, size) }
    let path = Path { $0.addLines(points) }
    return ZStack {
      ForEach(chart.lines, id: \.name) { line in
        Path { path in
          path.move(to: at(0, line.down, size))
          path.addLine(to: at(100, line.down, size))
        }
        .stroke(Look.dividerMedium, lineWidth: 1)
      }
      Path { under in
        guard let first = points.first, let last = points.last else { return }
        under.addLines([CGPoint(x: first.x, y: size.height)] + points + [CGPoint(x: last.x, y: size.height)])
      }
      .fill(Look.active.opacity(0.08))
      path.stroke(Look.active, style: StrokeStyle(lineWidth: 2, lineJoin: .round))
      if let ahead = chart.ahead, let last = chart.points.last {
        Path { path in
          path.move(to: at(last.across, last.down, size))
          path.addLine(to: at(last.across, ahead.down, size))
        }
        .stroke(Look.text2, style: StrokeStyle(lineWidth: 2, dash: [4, 4]))
      }
    }
    .accessibilityHidden(true)
  }

  /// Whether this day goes with what is pointed at: itself, or a competency its work was scored on.
  private func isLit(_ point: Rules.YearPoint) -> Bool {
    switch pointed {
    case .day(let day): return day == point.day
    case .competency(let id):
      let those = competencies?.groups.flatMap(\.bars).first { $0.id == id }?.pieces ?? []
      return those.isEmpty || point.pieces.contains { those.contains($0.id) }
    default: return true
    }
  }
}

/// A day takes the strip of the chart nearest to it, however close the days are.
private struct YearDay: View {
  let point: Rules.YearPoint
  let size: CGSize
  let isLast: Bool
  let isLit: Bool
  @Binding var pointed: Pointed?
  let show: (Door.AssessmentId) -> Void

  var body: some View {
    let isPointed = pointed == .day(point.day)
    let (left, right) = (size.width * point.from / 100, size.width * point.to / 100)
    let dot: CGFloat = isLast ? 14 : 8
    Button {
      if let first = point.pieces.first { show(first.id) }
    } label: {
      ZStack(alignment: .topLeading) {
        Color.clear
        if isPointed { Look.border2.frame(width: 1).offset(x: size.width * point.across / 100 - left) }
        Circle()
          .fill(point.level == 0 ? Look.text3 : Look.mark(point.level))
          .stroke(Look.surface, lineWidth: 2)
          .frame(width: dot, height: dot)
          .scaleEffect(isPointed ? 1.45 : 1)
          .opacity(isLit ? 1 : 0.28)
          .animation(.easeInOut(duration: Look.durationMicro), value: isPointed)
          .animation(.easeInOut(duration: Look.durationMicro), value: isLit)
          .offset(x: size.width * point.across / 100 - left - dot / 2, y: size.height * point.down / 100 - dot / 2)
      }
      .contentShape(.rect)
    }
    .buttonStyle(.bare)
    .frame(width: max(right - left, 1), height: size.height)
    .offset(x: left)
    .onHover { isOver in
      if isOver { pointed = .day(point.day) } else if pointed == .day(point.day) { pointed = nil }
    }
    .accessibilityLabel(point.said)
  }
}

/// The day pointed at: its date, the grade, and each piece with its score.
private struct YearTip: View {
  let point: Rules.YearPoint
  let size: CGSize

  private static let width: CGFloat = 240

  var body: some View {
    let x = min(max(size.width * point.across / 100 - Self.width / 2, 0), max(size.width - Self.width, 0))
    VStack(alignment: .leading, spacing: 2) {
      Text(point.name)
      Text("\(point.text) \(point.word)").font(.system(size: Look.textMd, weight: .bold)).foregroundStyle(Look.text)
      ForEach(point.pieces) { piece in
        HStack(spacing: Look.space4) {
          Text(piece.title).lineLimit(2)
          Spacer(minLength: 0)
          Text(piece.text).bold().foregroundStyle(Look.text)
        }
      }
      if !point.pieces.isEmpty {
        Text(point.pieces.count > 1 ? Labels.showThisWork : Labels.showItBelow)
          .fontWeight(.semibold).foregroundStyle(Look.link).padding(.top, Look.space1)
      }
    }
    .modifier(TipLook())
    .frame(width: Self.width, alignment: .leading)
    .fixedSize(horizontal: false, vertical: true)
    // Under the point when it is high in the chart, so it never hides the point.
    .alignmentGuide(.top) { tip in point.down < 50 ? -(size.height * point.down / 100 + 14) : tip.height }
    .offset(x: x, y: point.down < 50 ? 0 : size.height * point.down / 100 - 14)
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }
}

/// A small card beside what is pointed at.
struct TipLook: ViewModifier {
  func body(content: Content) -> some View {
    content
      .font(.system(size: Look.textSm))
      .foregroundStyle(Look.text2)
      .padding(.horizontal, 10)
      .padding(.vertical, Look.space2)
      .frame(maxWidth: .infinity, alignment: .leading)
      .background(Look.surface, in: .rect(cornerRadius: Look.radiusSm))
      .overlay { RoundedRectangle(cornerRadius: Look.radiusSm).strokeBorder(Look.border) }
      .shaded(Look.shadowMd)
  }
}
