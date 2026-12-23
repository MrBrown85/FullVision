import SwiftUI
import TeacherKit

/// How many got each level on each criterion or competency. A count lists its students (web/ResultsGrid.tsx).
struct ResultsRows: View {
  let rows: Rules.RowsShown
  let results: ClassResults
  let isWide: Bool
  @Environment(Desk.self) private var desk

  private typealias Labels = Rules.ClassResultsLabels
  private var cell: CGFloat { isWide ? 84 : 44 }
  private var last: CGFloat { isWide ? 84 : 60 }

  var body: some View {
    ResultsSection(title: Labels.results) {
      if rows.ways.isEmpty {
        Text(rows.name).font(.system(size: Look.textMd, weight: .semibold)).foregroundStyle(Look.text2)
      } else if let look = results.shown?.look {
        WayMenu(
          heading: Labels.results, name: rows.name, ways: rows.ways.map { ($0.id, $0.name) }, chosen: look.by
        ) { results.look(Rules.ResultsLook(by: $0, chart: look.chart), desk) }
      }
    } aside: {
    } content: {
      if !isWide { LevelNames(levels: rows.levels.map { ($0.level, $0.name) }) }
      VStack(spacing: Look.space1) {
        HStack(spacing: Look.space1) {
          Spacer(minLength: 0)
          ForEach(rows.levels, id: \.level) { level in
            HStack(spacing: 5) {
              LevelDot(level: level.level)
              if isWide { Text(level.name) }
            }
            .frame(width: cell)
            .help(level.name)
          }
          Text(Labels.average).frame(width: last, alignment: .trailing)
        }
        .font(.system(size: Look.textXs, weight: .semibold))
        .foregroundStyle(Look.text2)
        .accessibilityHidden(true)
        ForEach(rows.rows) { line($0) }
      }
      .lineLimit(1)
    }
  }

  private func line(_ row: Rules.RowOfCounts) -> some View {
    HStack(spacing: Look.space1) {
      Text(row.name).help(row.name).frame(maxWidth: .infinity, alignment: .leading)
      ForEach(row.cells, id: \.key) { count($0).frame(width: cell, height: 38) }
      Text(row.average.text)
        .fontWeight(.bold)
        .foregroundStyle(Look.markWords(row.average.level))
        .frame(width: last, alignment: .trailing)
        .accessibilityLabel("\(Labels.average) \(row.average.text)")
    }
  }

  @ViewBuilder private func count(_ cell: Rules.CellOfRow) -> some View {
    if cell.count == 0 {
      RoundedRectangle(cornerRadius: 6).fill(Look.bg)
    } else {
      Button {
        results.pick(cell.key, desk)
      } label: {
        Text("\(Int(cell.count))")
          .font(.system(size: Look.textMd, weight: .bold))
          .foregroundStyle(Look.markWords(cell.level))
          .frame(maxWidth: .infinity, maxHeight: .infinity)
          .background(Look.mark(cell.level).opacity(cell.strength / 100))
          .background(Look.markSoft(cell.level))
          .clipShape(.rect(cornerRadius: 6))
      }
      .buttonStyle(PartButton(isPicked: results.shown?.picked == cell.key))
      .accessibilityLabel(cell.words)
    }
  }
}

/// Which colour is which level.
struct LevelNames: View {
  let levels: [(level: Double, name: String)]

  var body: some View {
    HStack(spacing: Look.space3) {
      ForEach(levels, id: \.level) { level in
        HStack(spacing: 5) {
          LevelDot(level: level.level)
          Text(level.name)
        }
      }
    }
    .font(.system(size: Look.textXs))
    .foregroundStyle(Look.text2)
    .lineLimit(1)
    .accessibilityHidden(true)
  }
}
