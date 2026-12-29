import Charts
import SwiftUI
import TeacherKit

/// How the class did, on one quiet panel: the figures, the levels, how many are Missing, and how it compares with
/// earlier work (web/Band.tsx, CompleteResults.tsx and Compare.tsx).
struct ResultsBand: View {
  let shown: Rules.ResultsShown
  let isWide: Bool

  var body: some View {
    VStack(alignment: .leading, spacing: 14) {
      if !shown.figures.isEmpty { figures }
      if !shown.completion.isEmpty { CompletionShare(shown: shown) }
      LevelBar(levels: shown.levels)
      if let standing = shown.standing, !shown.lead.isEmpty || StatusCounts.has(standing) {
        Wrapping(across: Look.space4, down: Look.space2) {
          if !shown.lead.isEmpty { Text(shown.lead).fontWeight(.semibold) }
          StatusCounts(standing: standing)
        }
        .font(.system(size: Look.textSm))
        .ruled()
      }
      if !shown.others.isEmpty || shown.trend != nil {
        InColumns(isWide: isWide, gap: 28) {
          if !shown.others.isEmpty { OtherClasses(lines: shown.others).ruled() }
          if let trend = shown.trend { TrendLine(trend: trend).ruled() }
          if isWide, shown.others.isEmpty || shown.trend == nil { Color.clear.frame(height: 0) }
        }
      }
    }
    .padding(Look.space4)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(Look.bg, in: .rect(cornerRadius: 10))
  }

  /// Four across, or two over two where they do not fit.
  private var figures: some View {
    ViewThatFits(in: .horizontal) {
      HStack(alignment: .top, spacing: Look.space3) { figures(shown.figures[...]) }
      Grid(alignment: .topLeading, horizontalSpacing: Look.space3, verticalSpacing: Look.space3) {
        GridRow { figures(shown.figures.prefix(2)) }
        GridRow { figures(shown.figures.dropFirst(2)) }
      }
    }
  }

  private func figures(_ some: ArraySlice<Rules.Figure>) -> some View {
    ForEach(some, id: \.name) { figure in
      VStack(alignment: .leading, spacing: 2) {
        Text(figure.name).font(.system(size: Look.textXs)).foregroundStyle(Look.text2)
        HStack(alignment: .firstTextBaseline, spacing: 0) {
          Text(figure.text).font(.system(size: 20, weight: .bold))
          Text(figure.more).font(.system(size: Look.textSm, weight: .semibold))
        }
        .foregroundStyle(figure.level == 0 ? Look.text : Look.mark(figure.level))
      }
      .fixedSize()
      .frame(maxWidth: .infinity, alignment: .leading)
      .accessibilityElement(children: .combine)
    }
  }
}

extension View {
  /// A fine line over a part of the band.
  fileprivate func ruled() -> some View {
    padding(.top, Look.space3)
      .frame(maxWidth: .infinity, alignment: .leading)
      .overlay(alignment: .top) { Look.dividerSubtle.frame(height: 1) }
  }
}

/// Complete/Incomplete work: a ring of who has done it, the class's average inside, and the counts beside it.
private struct CompletionShare: View {
  let shown: Rules.ResultsShown

  var body: some View {
    HStack(spacing: 28) {
      Chart(shown.completion, id: \.kind) { part in
        SectorMark(
          angle: .value(part.name, part.count), innerRadius: .fixed(44), outerRadius: .fixed(60), angularInset: 1
        )
        .foregroundStyle(colour(part.kind))
      }
      .frame(width: 120, height: 120)
      .overlay {
        VStack(spacing: 0) {
          Text(shown.average.text)
            .font(.system(size: 20, weight: .bold))
            .foregroundStyle(Look.mark(shown.average.level))
          Text(ResultsPanel.Labels.average).font(.system(size: Look.textXs)).foregroundStyle(Look.text2)
        }
      }
      .accessibilityElement(children: .ignore)
      .accessibilityLabel("\(ResultsPanel.Labels.classAverage) \(shown.average.text). \(shown.completionWords)")
      ViewThatFits(in: .horizontal) {
        HStack(alignment: .top, spacing: 28) {
          counts(shown.completion.prefix(3))
          counts(shown.completion.dropFirst(3))
        }
        counts(shown.completion[...])
      }
      .accessibilityHidden(true)
    }
  }

  private func counts(_ parts: ArraySlice<Rules.CompletionPart>) -> some View {
    VStack(spacing: Look.space2) {
      ForEach(parts, id: \.kind) { part in
        HStack(spacing: Look.space2) {
          mark(part.kind).frame(width: 32, alignment: .leading)
          Text(part.name).fixedSize()
          Spacer(minLength: 0)
          Text("\(Int(part.count))").font(.system(size: Look.textMd, weight: .bold))
        }
      }
    }
    .frame(maxWidth: .infinity)
  }

  /// Missing and Excused as they are on a score. The others by their colour in the ring.
  @ViewBuilder private func mark(_ kind: Rules.CompletionPart.Kind) -> some View {
    switch kind {
    case .missing: StatusMark(mark: Shared.missingMark)
    case .excused: StatusMark(mark: Shared.excusedMark)
    default: RoundedRectangle(cornerRadius: 3).fill(colour(kind)).frame(width: 12, height: 12)
    }
  }

  private func colour(_ kind: Rules.CompletionPart.Kind) -> Color {
    switch kind {
    case .complete: Look.mark(3)
    case .incomplete: Look.mark(1)
    case .unmarked: Look.text3
    case .missing: Look.score1Dark
    case .excused: Look.accentPurple
    }
  }
}

/// The same work's average in each class it was copied to. Another class's name opens its Gradebook.
private struct OtherClasses: View {
  let lines: [Rules.ClassLine]
  @Environment(Desk.self) private var desk

  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      Text(ResultsPanel.Labels.otherClasses).font(.system(size: Look.textXs)).foregroundStyle(Look.text2)
      Grid(horizontalSpacing: Look.space2, verticalSpacing: 6) {
        ForEach(lines, id: \.classId) { line in
          GridRow {
            if line.isThis {
              Text(line.name).fontWeight(.bold).frame(maxWidth: .infinity, alignment: .leading)
            } else {
              Button(line.name) { Task { await desk.openClass(line.classId) } }
                .buttonStyle(NameButton())
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            Track(fill: line.fill).frame(width: 70)
            Text(line.text).fontWeight(.bold).fixedSize().gridColumnAlignment(.trailing)
          }
        }
      }
      .font(.system(size: Look.textSm))
      .lineLimit(1)
    }
  }
}

/// The class's averages on earlier work of the same kind, in grey, up to this one.
private struct TrendLine: View {
  let trend: Rules.TrendShown

  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      Text(trend.label).font(.system(size: Look.textXs)).foregroundStyle(Look.text2)
      GeometryReader { room in
        let places = trend.places.map { CGPoint(x: $0.x * room.size.width, y: $0.y) }
        Path { $0.addLines(places) }
          .stroke(Look.text3, style: StrokeStyle(lineWidth: 2, lineCap: .round, lineJoin: .round))
        ForEach(places.indices, id: \.self) { at in
          let isThis = trend.points[at].isThis
          Circle()
            .fill(isThis ? Look.text3 : Look.surface)
            .strokeBorder(Look.text3, lineWidth: 2)
            .frame(width: isThis ? 9 : 7, height: isThis ? 9 : 7)
            .position(places[at])
        }
      }
      .frame(height: 44)
      HStack(spacing: 0) {
        ForEach(trend.points.indices, id: \.self) { at in
          VStack(spacing: 0) {
            Text(trend.points[at].day).foregroundStyle(Look.text2)
            Text(trend.points[at].text).font(.system(size: Look.textXs, weight: .bold))
          }
          .frame(maxWidth: .infinity)
        }
      }
      .font(.system(size: 11))
      .lineLimit(1)
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(trend.words)
  }
}
