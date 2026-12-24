import SwiftUI
import TeacherKit

private typealias Labels = Rules.AssignmentsLabels

/// Every assessment as a row, its boxes changed in place (web/bulk/BulkEdit.tsx).
struct BulkEdit: View {
  let page: AssignmentsModel
  @State private var model: BulkModel
  @Environment(\.accessibilityReduceMotion) private var isStill

  init(model page: AssignmentsModel) {
    self.page = page
    _model = State(initialValue: BulkModel(page))
  }

  private struct Asked: Equatable {
    let read: AssignmentsModel.Asked
    let asked: Rules.WorkAsked?
    let presses: Int
  }

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      if let table = model.table, let wanted = model.wanted {
        BulkFilters(table: table, wanted: wanted, model: model)
        if !table.selected.isEmpty { BulkBar(table: table, model: model) }
        if !table.sorted.isEmpty { sortBar(table) }
        if !table.reopen.isEmpty {
          Button(table.reopen) { model.press(isAssign: false) }.buttonStyle(.borderedProminent)
        }
        rows(table)
      } else {
        ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
      }
    }
    .padding(Look.space3)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .task(id: Asked(read: page.readFor, asked: page.page?.asked, presses: model.presses)) { await model.read() }
  }

  /// A sort changes nothing until it is kept.
  private func sortBar(_ table: Rules.BulkTable) -> some View {
    HStack(spacing: Look.space3) {
      Text(table.sorted).spoken(table.sorted)
      Spacer(minLength: 0)
      Button(Labels.keepOrder) { model.keepOrder() }
      Button(Labels.myOrder) { model.unsort() }.buttonStyle(.plain).foregroundStyle(Look.link)
    }
  }

  private func rows(_ table: Rules.BulkTable) -> some View {
    GeometryReader { room in
      let widths = BulkWidths(table.columns, room: room.size.width)
      ScrollView {
        LazyVStack(spacing: 0, pinnedViews: .sectionHeaders) {
          Section {
            ForEach(Array(table.rows.enumerated()), id: \.element.key) { at, row in
              let beside = (
                above: at > 0 ? table.rows[at - 1].id : nil,
                below: at + 1 < table.rows.count ? table.rows[at + 1].id : nil
              )
              BulkRow(row: row, table: table, widths: widths, beside: beside, model: model)
              Divider()
            }
            if !table.none.isEmpty { none(table) }
          } header: {
            BulkHeads(table: table, widths: widths, model: model)
          }
        }
        .animation(.timingCurve(0.2, 0.8, 0.2, 1, duration: isStill ? 0 : 0.2), value: table.rows.map(\.key))
      }
    }
    .background { RoundedRectangle(cornerRadius: Look.radius).fill(Look.surface).strokeBorder(Look.border) }
    .clipShape(.rect(cornerRadius: Look.radius))
  }

  private func none(_ table: Rules.BulkTable) -> some View {
    HStack(spacing: Look.space1) {
      Text(table.none).foregroundStyle(Look.text2)
      if table.canClear {
        Button(Labels.clearList) { model.clearFilters() }.buttonStyle(.plain).foregroundStyle(Look.link)
      }
    }
    .padding(Look.space6)
  }
}

/// How wide each column is: it fits any window, and nothing scrolls sideways.
struct BulkWidths {
  private static let shares: [String: CGFloat] = [
    "title": 3.2, "module": 1.8, "category": 1.9, "assigned": 1.5, "due": 1.5, "factor": 1.2, "scoring": 1.3,
    "sends": 1.4, "late": 1.5,
  ]
  /// The handle, the box and Open.
  static let handle: CGFloat = 26
  static let tick: CGFloat = 26
  static let open: CGFloat = 60
  private let each: CGFloat

  init(_ columns: [Rules.BulkColumn], room: CGFloat) {
    let all = columns.reduce(0) { $0 + (Self.shares[$1.id] ?? 1) }
    each = max(0, room - Self.handle - Self.tick - Self.open - 2 * Look.space2) / max(all, 1)
  }

  func of(_ column: String) -> CGFloat { each * (Self.shares[column] ?? 1) }
}

/// The columns' names. One that sorts does on a press, and again turns it round.
private struct BulkHeads: View {
  let table: Rules.BulkTable
  let widths: BulkWidths
  let model: BulkModel

  var body: some View {
    HStack(alignment: .top, spacing: 0) {
      Color.clear.frame(width: BulkWidths.handle, height: 1)
      Toggle(
        Labels.selectAll,
        isOn: Binding {
          table.isAllTicked
        } set: {
          model.tick(nil, $0, isRun: false)
        }
      )
      .toggleStyle(.checkbox).labelsHidden()
      .frame(width: BulkWidths.tick, alignment: .leading)
      ForEach(table.columns) { column in
        VStack(alignment: .leading, spacing: 2) {
          if column.sorts.isEmpty { Text(column.name) } else { sorter(column) }
          if !column.note.isEmpty { Text(column.note).font(.system(size: Look.text2xs)).foregroundStyle(Look.text2) }
        }
        .padding(.trailing, Look.space2)
        .frame(width: widths.of(column.id), alignment: .leading)
      }
      Spacer(minLength: 0)
    }
    .font(.system(size: Look.textXs, weight: .semibold))
    .lineLimit(1)
    .padding(Look.space2)
    .background(Look.surface2)
    .overlay(alignment: .bottom) { Divider() }
  }

  private func sorter(_ column: Rules.BulkColumn) -> some View {
    let mark = column.sorts == "up" ? " ↑" : column.sorts == "down" ? " ↓" : ""
    return Button(column.name + mark) { model.sort(column.id) }
      .buttonStyle(.plain)
      .accessibilityLabel(column.name)
      .accessibilityValue(column.sorts == "up" ? "Ascending" : column.sorts == "down" ? "Descending" : "")
  }
}
