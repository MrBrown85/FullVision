import SwiftUI
import TeacherKit

private typealias Labels = Rules.QuizzesLabels

/// Everyone's level on each competency, in one table. A name or a level opens that student (web/ByCompetency.tsx).
struct QuizLevelsPart: View {
  let table: Rules.LevelsTable
  let model: QuizModel

  private static let name: CGFloat = 200
  private static let total: CGFloat = 90
  private static let least: CGFloat = 170

  var body: some View {
    GeometryReader { room in
      let across = room.size.width - 2 * Look.space5
      let each = max(
        Self.least, (across - Self.name - Self.total) / CGFloat(max(1, table.columns.count)))
      ScrollView(.horizontal) {
        VStack(spacing: 0) {
          line(each) {
            Text(Labels.student).frame(width: Self.name, alignment: .leading)
          } cells: {
            ForEach(table.columns.indices, id: \.self) { column in
              Text(table.columns[column]).lineLimit(2).frame(width: each, alignment: .leading)
            }
          } total: {
            Text(Labels.total)
          }
          .font(.system(size: Look.textSm, weight: .semibold))
          ScrollView {
            VStack(spacing: 0) { ForEach(table.rows, id: \.key) { row($0, each) } }.padding(.bottom, Look.space8)
          }
        }
        .padding(.horizontal, Look.space5)
      }
    }
  }

  private func line(
    _ each: CGFloat, @ViewBuilder name: () -> some View, @ViewBuilder cells: () -> some View,
    @ViewBuilder total: () -> some View
  ) -> some View {
    VStack(spacing: 0) {
      HStack(spacing: 0) {
        name()
        cells()
        total().frame(width: Self.total, alignment: .leading)
      }
      .padding(.vertical, Look.space2)
      Look.dividerSubtle.frame(height: 1)
    }
  }

  private func row(_ row: Rules.LevelsRow, _ each: CGFloat) -> some View {
    line(each) {
      HStack(spacing: Look.space2) {
        if row.isTry { Text(row.name) } else { QuizName(name: row.name, student: row.student, model: model) }
        if !row.tag.isEmpty { QuizTag(words: row.tag) }
      }
      .padding(.leading, row.isTry ? Look.space6 : 0)
      .frame(width: Self.name, alignment: .leading)
    } cells: {
      if row.why.isEmpty {
        ForEach(row.cells.indices, id: \.self) { cell(row.cells[$0], row).frame(width: each, alignment: .leading) }
      } else {
        Text(row.why).frame(width: each * CGFloat(max(1, table.columns.count)), alignment: .leading)
      }
    } total: {
      Text(row.total).monospacedDigit()
    }
  }

  @ViewBuilder private func cell(_ cell: Rules.LevelCell, _ row: Rules.LevelsRow) -> some View {
    let open = { model.open(row.student, at: cell.question) }
    switch cell.look {
    case .words: Text(cell.words)
    case .assess: Button(cell.words, action: open)
    case .saved, .suggested:
      HStack(spacing: Look.space2) {
        Button(action: open) { level(cell) }.buttonStyle(.plain)
          .help(cell.look == .suggested ? Shared.suggested : "")
          .accessibilityLabel(cell.look == .suggested ? "\(cell.words), \(Shared.suggested)" : cell.words)
        Text(cell.evidence).monospacedDigit()
      }
      .lineLimit(1)
    }
  }

  /// Solid once saved, dashed while suggested.
  private func level(_ cell: Rules.LevelCell) -> some View {
    let shape = RoundedRectangle(cornerRadius: Look.radiusSm)
    let isSaved = cell.look == .saved
    return Text(cell.words)
      .fontWeight(isSaved ? .bold : .semibold)
      .foregroundStyle(isSaved ? Look.onMark : Look.markWords(cell.level))
      .padding(.horizontal, Look.space3)
      .frame(minHeight: 44)
      .background {
        if isSaved {
          shape.fill(Look.mark(cell.level))
        } else {
          shape.strokeBorder(Look.markWords(cell.level), style: .init(lineWidth: 1.5, dash: [4, 3]))
        }
      }
      .contentShape(.rect)
  }
}
