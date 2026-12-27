import SwiftUI
import TeacherKit

private typealias Labels = Rules.AssignmentsLabels

/// Every assessment as a row, its boxes changed in place (web/bulk/BulkEdit.tsx).
struct BulkEdit: View {
  let page: AssignmentsModel
  @State private var model: BulkModel
  @State private var turns = BulkTurns()
  @Environment(\.accessibilityReduceMotion) private var isStill

  init(model page: AssignmentsModel) {
    self.page = page
    _model = State(initialValue: page.views.bulk ?? BulkModel(page))
  }

  private struct Asked: Equatable {
    let read: AssignmentsModel.Asked
    let asked: Rules.WorkAsked?
    let presses: Int
  }

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      if let table = model.table, let wanted = model.wanted {
        BulkFilters(table: table, wanted: wanted, model: model)
        VStack(spacing: 0) {
          if !table.selected.isEmpty { BulkBar(table: table, model: model).modifier(BulkBand()) }
          if !table.sorted.isEmpty { sortBar(table).modifier(BulkBand()) }
          if !table.reopen.isEmpty {
            Button(table.reopen) { model.press(isAssign: false) }.buttonStyle(.main).modifier(BulkBand())
          }
          rows(table)
        }
        .clipShape(.rect(cornerRadius: Look.radiusLg))
        .onSurface(Look.radiusLg, Look.shadowSm)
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
      Button(Labels.myOrder) { model.unsort() }.buttonStyle(.blueWords).fontWeight(.semibold)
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
              BulkRow(row: row, table: table, widths: widths, beside: beside, model: model, turns: turns)
              Look.dividerSubtle.frame(height: 1)
            }
            if !table.none.isEmpty { none(table) }
          } header: {
            BulkHeads(table: table, widths: widths, model: model)
          }
        }
        .animation(.timingCurve(0.2, 0.8, 0.2, 1, duration: isStill ? 0 : 0.2), value: table.rows.map(\.key))
      }
    }
  }

  private func none(_ table: Rules.BulkTable) -> some View {
    HStack(spacing: Look.space1) {
      Text(table.none).foregroundStyle(Look.text2)
      if table.canClear {
        Button(Labels.clearList) { model.clearFilters() }.buttonStyle(.blueWords).fontWeight(.semibold)
      }
    }
    .frame(maxWidth: .infinity)
    .padding(Look.space8)
  }
}

/// A band over the rows, tinted: what is ticked, and how the list is sorted (web/bulk/BulkEdit.module.css, `.bar`).
private struct BulkBand: ViewModifier {
  func body(content: Content) -> some View {
    content
      .font(.system(size: Look.textSm))
      .padding(.horizontal, Look.space3)
      .padding(.vertical, Look.space2)
      .frame(maxWidth: .infinity, alignment: .leading)
      .background(Look.focusBannerBg)
      .overlay(alignment: .bottom) { Look.dividerSubtle.frame(height: 1) }
  }
}

/// How wide each column is: it fits any window, and nothing scrolls sideways.
struct BulkWidths {
  private static let shares: [String: CGFloat] = [
    "title": 304, "module": 124, "category": 138, "assigned": 132, "due": 132, "factor": 88, "scoring": 104,
    "sends": 124, "late": 166,
  ]
  /// The handle, the box and Open.
  static let handle: CGFloat = 24
  static let tick: CGFloat = 26
  static let open: CGFloat = 56
  private let each: CGFloat

  init(_ columns: [Rules.BulkColumn], room: CGFloat) {
    let all = columns.reduce(0) { $0 + (Self.shares[$1.id] ?? 124) }
    each = max(0, room - Self.handle - Self.tick - Self.open - 2 * Look.space2) / max(all, 1)
  }

  func of(_ column: String) -> CGFloat { each * (Self.shares[column] ?? 124) }
}

/// The columns' names. One that sorts does on a press, and again turns it round.
private struct BulkHeads: View {
  let table: Rules.BulkTable
  let widths: BulkWidths
  let model: BulkModel

  var body: some View {
    HStack(spacing: 0) {
      Color.clear.frame(width: BulkWidths.handle, height: 1)
      Toggle(
        Labels.selectAll,
        isOn: Binding {
          table.isAllTicked
        } set: {
          model.tick(nil, $0, isRun: false)
        }
      )
      .toggleStyle(.houseTick).labelsHidden()
      .frame(width: BulkWidths.tick, alignment: .leading)
      ForEach(table.columns) { column in
        VStack(alignment: .leading, spacing: 2) {
          if column.sorts.isEmpty { Text(column.name) } else { sorter(column) }
          if !column.note.isEmpty { Text(column.note).fontWeight(.regular) }
        }
        .padding(.horizontal, Look.space1)
        .frame(width: widths.of(column.id), alignment: .leading)
      }
      Spacer(minLength: 0)
    }
    .font(.system(size: Look.textXs, weight: .semibold))
    .lineLimit(1)
    .foregroundStyle(Look.text2)
    .padding(Look.space2)
    .background(Look.surface)
    .overlay(alignment: .bottom) { Look.dividerSubtle.frame(height: 1) }
  }

  private func sorter(_ column: Rules.BulkColumn) -> some View {
    let mark = column.sorts == "up" ? " ↑" : column.sorts == "down" ? " ↓" : ""
    return Button(column.name + mark) { model.sort(column.id) }
      .buttonStyle(.bare)
      .foregroundStyle(mark.isEmpty ? Look.text2 : Look.text)
      .accessibilityLabel(column.name)
      .accessibilityValue(column.sorts == "up" ? "Ascending" : column.sorts == "down" ? "Descending" : "")
  }
}
