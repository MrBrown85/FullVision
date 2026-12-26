import Charts
import SwiftUI
import TeacherKit

/// Score Spread: the class's scores from none of the points to all of them, as Bars, a Donut or Dots
/// (web/Spread.tsx and Donut.tsx).
struct ScoreSpread: View {
  let spread: Rules.SpreadShown
  let results: ClassResults
  @Environment(Desk.self) private var desk

  private static let tall: CGFloat = 150

  var body: some View {
    ResultsSection(title: Rules.ClassResultsLabels.scoreSpread) {
      if let look = results.shown?.look {
        WayMenu(
          heading: Rules.ClassResultsLabels.scoreSpread, name: spread.name,
          ways: spread.charts.map { ($0.id, $0.name) }, chosen: look.chart
        ) { results.look(Rules.ResultsLook(by: look.by, chart: $0)) }
      }
    } aside: {
    } content: {
      if results.shown?.look.chart != .donut { LevelNames(levels: spread.slices.map { ($0.level, $0.name) }) }
      switch results.shown?.look.chart {
      case .donut: donut
      case .dots: dots
      default: bars
      }
    }
  }

  private var picked: String? { results.shown?.picked }

  private var bars: some View {
    Chart(spread.bars, id: \.key) { bar in
      ForEach(bar.stack.reversed(), id: \.level) { part in
        BarMark(x: .value("", bar.points), y: .value("", part.height), width: .ratio(0.86))
          .foregroundStyle(Look.mark(part.level))
      }
    }
    .chartXScale(domain: spread.bars.map(\.points))
    .chartYScale(domain: 0...Double(Self.tall))
    .chartXAxis {
      AxisMarks { AxisValueLabel().font(.system(size: 11)).foregroundStyle(Look.text2) }
    }
    .chartYAxis(.hidden)
    .accessibilityHidden(true)
    .chartOverlay { chart in
      GeometryReader { room in
        if let plot = chart.plotFrame.map({ room[$0] }) {
          ZStack(alignment: .topLeading) {
            HStack(spacing: 0) { ForEach(spread.bars, id: \.key) { barButton($0) } }
            median
          }
          .frame(width: plot.width, height: plot.height)
          .overlay(alignment: .bottom) { Look.dividerStrong.frame(height: 1) }
          .offset(x: plot.minX, y: plot.minY)
        }
      }
    }
    .frame(height: Self.tall + 20)
    .padding(.top, 22)
  }

  /// A bar's count over it, and the whole of its column to press.
  @ViewBuilder private func barButton(_ bar: Rules.BarShown) -> some View {
    if bar.count == 0 {
      Color.clear
    } else {
      Button {
        results.pick(bar.key)
      } label: {
        VStack(spacing: 3) {
          Spacer(minLength: 0)
          Text("\(Int(bar.count))").font(.system(size: Look.textXs, weight: .bold))
          Color.clear.frame(height: bar.stack.reduce(0) { $0 + $1.height })
        }
        .frame(maxWidth: .infinity)
      }
      .buttonStyle(PartButton(isPicked: picked == bar.key, radius: 4))
      .accessibilityLabel(bar.words)
      .help(bar.words)
    }
  }

  /// Where the middle score is: a dashed line, and its name over it.
  private var median: some View {
    GeometryReader { room in
      let at = spread.median.at * room.size.width
      Path { line in
        line.move(to: CGPoint(x: at, y: -6))
        line.addLine(to: CGPoint(x: at, y: room.size.height))
      }
      .stroke(Look.text, style: StrokeStyle(lineWidth: 2, dash: [4, 3]))
      Text(spread.median.words)
        .font(.system(size: Look.textXs, weight: .bold))
        .fixedSize()
        .position(x: at, y: -15)
    }
    .allowsHitTesting(false)
  }

  /// The levels beside the ring, or under it where their names don't fit.
  private var donut: some View {
    ViewThatFits(in: .horizontal) {
      HStack(spacing: Look.space8) {
        ring
        slices
      }
      VStack(spacing: Look.space4) {
        ring
        slices
      }
    }
  }

  private var slices: some View { VStack(spacing: 2) { ForEach(spread.slices, id: \.key) { sliceButton($0) } } }

  private var ring: some View {
    Chart(spread.slices, id: \.key) { slice in
      let isPicked = picked == slice.key
      SectorMark(
        angle: .value(slice.name, slice.count), innerRadius: .fixed(isPicked ? 49 : 52),
        outerRadius: .fixed(isPicked ? 79 : 76), angularInset: 1.5
      )
      .foregroundStyle(Look.mark(slice.level))
      .opacity(isPicked || !spread.slices.contains { $0.key == picked } ? 1 : 0.35)
    }
    .frame(width: 160, height: 160)
    .overlay {
      VStack(spacing: 0) {
        Text(spread.total).font(.system(size: 24, weight: .bold))
        Text(Rules.ClassResultsLabels.scored).font(.system(size: Look.textXs)).foregroundStyle(Look.text2)
      }
    }
    .accessibilityHidden(true)
  }

  private func sliceButton(_ slice: Rules.SliceShown) -> some View {
    Button {
      results.pick(slice.key)
    } label: {
      HStack(spacing: Look.space2) {
        RoundedRectangle(cornerRadius: 3).fill(Look.mark(slice.level)).frame(width: 12, height: 12)
        HStack(spacing: 0) {
          Text(slice.name)
          if !slice.points.isEmpty { Text(" · \(slice.points)").foregroundStyle(Look.text2) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        Text("\(Int(slice.count))").fontWeight(.bold).foregroundStyle(Look.markWords(slice.level))
        Text(slice.share).foregroundStyle(Look.text2).frame(width: 44, alignment: .trailing)
      }
      .font(.system(size: Look.textSm))
      .lineLimit(1)
      .padding(.horizontal, Look.space2)
      .padding(.vertical, 6)
    }
    .buttonStyle(PartButton(isPicked: picked == slice.key))
    .disabled(slice.count == 0)
  }

  /// Each student a dot at their score. A dot opens the student's page.
  private var dots: some View {
    VStack(spacing: 2) {
      GeometryReader { room in
        median
        ForEach(spread.dots, id: \.studentId) { dot in
          Button {
            desk.place = .student(dot.studentId)
          } label: {
            Circle().fill(Look.mark(dot.level)).stroke(Look.surface, lineWidth: 1.5).frame(width: 12, height: 12)
          }
          .buttonStyle(.bare)
          .help(dot.words)
          .accessibilityLabel(dot.words)
          .position(x: dot.at * room.size.width, y: room.size.height - dot.bottom - 6)
        }
      }
      .frame(height: Self.tall)
      .overlay(alignment: .bottom) { Look.dividerStrong.frame(height: 1) }
      GeometryReader { room in
        ForEach(spread.ticks, id: \.at) { tick in
          Text(tick.words).fixedSize().position(x: tick.at * room.size.width, y: 8)
        }
      }
      .font(.system(size: 11))
      .foregroundStyle(Look.text2)
      .frame(height: 16)
      .accessibilityHidden(true)
    }
    .padding(.horizontal, Look.space2)
    .padding(.top, 22)
  }
}
