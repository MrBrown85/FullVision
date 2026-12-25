import SwiftUI
import TeacherKit

private typealias Labels = Rules.DashboardLabels

/// The students as a table: a row for each, a column for each folder and competency, and the class under them
/// (features/dashboard/web/StudentGrid.tsx). A wide one scrolls sideways in its own box.
struct StudentsGridPart: View {
  let grid: Rules.StudentsGrid
  let isDimming: Bool
  let model: StudentsModel
  let page: DashboardModel
  @State private var over: Door.StudentId?
  /// How tall the headings and the foot are: their tint is the box's own, and stays as the table scrolls under it.
  @State private var headTall: CGFloat = 0
  @State private var footTall: CGFloat = 0

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      ViewThatFits(in: .horizontal) {
        table
        ScrollView(.horizontal) { table }.fixedSize(horizontal: false, vertical: true)
      }
      .background(alignment: .top) { Look.bg.frame(height: headTall) }
      .background(alignment: .bottom) { Look.bg.frame(height: footTall) }
      .clipShape(.rect(cornerRadius: Look.radius))
      .modifier(Paper())
      if !grid.key.isEmpty { key }
    }
  }

  private var last: Int { grid.headings.count - 1 }

  private var table: some View {
    Grid(horizontalSpacing: 0, verticalSpacing: 0) {
      GridRow {
        ForEach(Array(grid.headings.enumerated()), id: \.element.id) { index, heading in
          GridTitle(heading: heading) { model.press(heading) }
            .modifier(Cell(side: side(index), fill: .clear, edge: Look.dividerStrong, vertical: .bottom))
            .onGeometryChange(for: CGFloat.self) {
              $0.size.height
            } action: {
              headTall = $0
            }
        }
      }
      ForEach(grid.rows) { row in
        GridRow { cells(row) }
          .opacity(isDimming && !row.flagged ? 0.35 : 1)
          .onHover { isOn in if isOn { over = row.id } else if over == row.id { over = nil } }
      }
      GridRow {
        Text(Labels.classAverageShort).modifier(Cell(side: .leading, fill: .clear, edge: .clear))
          .onGeometryChange(for: CGFloat.self) {
            $0.size.height
          } action: {
            footTall = $0
          }
        ForEach(Array(grid.averages.enumerated()), id: \.offset) { average in
          Text(average.element).fontDesign(.monospaced).modifier(Cell(side: .center, fill: .clear, edge: .clear))
        }
        Color.clear.frame(width: 1, height: 1).modifier(Cell(side: .trailing, fill: .clear, edge: .clear))
      }
      .fontWeight(.bold)
      .foregroundStyle(Look.text2)
    }
    .font(.system(size: Look.textSm))
    .animation(Look.easeOut(Look.durationMicro).delay(isDimming ? 0.12 : 0), value: isDimming)
  }

  private func side(_ index: Int) -> Alignment { index == 0 ? .leading : index == last ? .trailing : .center }

  /// The name is the only way to the student's page.
  @ViewBuilder private func cells(_ row: Rules.GridRow) -> some View {
    let fill = over == row.id ? Look.overlayHover : .clear
    let look = { (side: Alignment) in Cell(side: side, fill: fill, edge: Look.dividerSubtle) }
    Button {
      page.openStudent(row.id)
    } label: {
      UnderlinedWords(words: row.name).fontWeight(.semibold)
    }
    .buttonStyle(.plain)
    .accessibilityAddTraits(.isLink)
    .modifier(look(.leading))
    ForEach(Array(row.cells.enumerated()), id: \.offset) { cell in
      value(cell.element).modifier(look(.center))
    }
    Text(row.observed)
      .fontWeight(row.isLongAgo ? .semibold : .regular)
      .foregroundStyle(row.isLongAgo ? Look.score2Text : Look.text2)
      .modifier(look(.trailing))
  }

  private func value(_ cell: Rules.GridCell) -> some View {
    HStack(spacing: Look.space1) {
      if !cell.shape.isEmpty { Text(cell.shape).accessibilityHidden(true) }
      Text(cell.text)
    }
    .fontDesign(.monospaced)
    .fontWeight(.semibold)
    .foregroundStyle(Look.scoreWords(cell.level, none: Look.text3))
    .padding(.horizontal, Look.space2)
    .padding(.vertical, 2)
    .background(Look.scoreBg(cell.level), in: .rect(cornerRadius: 6))
    .help(cell.tip)
  }

  /// What the shapes say.
  private var key: some View {
    HStack(spacing: Look.space4) {
      ForEach(grid.key, id: \.name) { says in
        HStack(spacing: Look.space1) {
          Text(says.shape).accessibilityHidden(true)
          Text(says.name)
        }
      }
    }
    .font(.system(size: Look.textXs))
    .foregroundStyle(Look.text2)
    .padding(.horizontal, Look.space1)
  }
}

/// One cell of the table, with a line under it.
private struct Cell: ViewModifier {
  let side: Alignment
  let fill: Color
  let edge: Color
  var vertical = VerticalAlignment.center

  func body(content: Content) -> some View {
    content
      .lineLimit(1)
      .fixedSize()
      .padding(.horizontal, 10)
      .padding(.vertical, 5)
      .frame(
        maxWidth: .infinity, maxHeight: .infinity, alignment: Alignment(horizontal: side.horizontal, vertical: vertical)
      )
      .background(fill)
      .overlay(alignment: .bottom) { edge.frame(height: 1) }
  }
}

/// A heading, which sorts by its column, under bars of how many of the class are at each level.
private struct GridTitle: View {
  let heading: Rules.GridHeading
  let sort: () -> Void
  @State private var isOver = false

  var body: some View {
    let isSorted = heading.sorted != .none
    VStack(spacing: Look.space1) {
      if !heading.bars.isEmpty {
        HStack(alignment: .bottom, spacing: 3) {
          ForEach(heading.bars, id: \.level) { bar in
            VStack(spacing: 2) {
              Text("\(Int(bar.count))").font(.system(size: Look.text2xs, weight: .medium))
              UnevenRoundedRectangle(topLeadingRadius: 3, topTrailingRadius: 3)
                .fill(Look.level(bar.level))
                .frame(width: 14, height: 2 + bar.height * 0.28)
            }
          }
        }
        .frame(height: 48, alignment: .bottom)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(heading.spokenBars)
      }
      Button(action: sort) {
        HStack(spacing: 3) {
          Text(heading.name)
          if isSorted { Text(heading.sorted == .ascending ? "↑" : "↓").accessibilityHidden(true) }
        }
        .fontWeight(.semibold)
        .foregroundStyle(isSorted || isOver ? Look.text : Look.text2)
        .padding(.horizontal, Look.space1)
        .padding(.vertical, 2)
        .background(isOver ? Look.overlayHover : .clear, in: .rect(cornerRadius: 6))
        .contentShape(.rect)
      }
      .buttonStyle(.plain)
      .onHover { isOver = $0 }
      .accessibilityLabel(heading.name)
      .accessibilityValue(isSorted ? heading.sorted.rawValue : "")
    }
    .help(heading.tip)
  }
}
