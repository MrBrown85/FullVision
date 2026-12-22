import SwiftUI
import TeacherKit

/// The AppKit grid in the page, with the corner over its names.
struct GridBox: NSViewRepresentable {
  let shown: GridShown
  let model: GradebookModel
  let desk: Desk

  func makeNSView(context: Context) -> GridScroll {
    let corner = NSHostingView(rootView: GridCorner(model: model).environment(desk))
    let grid = GridScroll(shown, corner: corner)
    grid.onChoose = { [model] place in model.place = place }
    grid.onOpen = { [desk] id in desk.place = .student(id) }
    grid.onKey = { [model, desk, weak grid] key, shift in
      model.press(key, shift: shift, desk) { back in grid?.leave(back: back) }
    }
    grid.titleAt = { [model, desk] x, up in await model.title(at: x, up: up, desk) }
    return grid
  }

  func updateNSView(_ grid: GridScroll, context: Context) {
    let view = Rules.GradebookLabels.self
    grid.cells.label = shown.layout.isScores ? view.scores : view.competencies
    grid.show(shown, place: model.place)
  }
}

/// Over the names: Newest First, the choice of rubric columns in Competencies, and the two ways to sort the rows.
struct GridCorner: View {
  @Environment(Desk.self) private var desk
  let model: GradebookModel

  private typealias Labels = Rules.GradebookLabels

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      if let sheet = model.sheet {
        Toggle(
          Labels.newestFirst,
          isOn: Binding {
            sheet.newestFirst
          } set: { newest in
            Task { try? await desk.door.setNewestFirst(newest) }
          }
        )
        .toggleStyle(.button)
        .help(Labels.newestFirstTip)
        if model.view == .competencies, sheet.hasRubrics { rubrics(sheet.rubrics) }
        Spacer(minLength: 0)
        HStack(alignment: .bottom, spacing: Look.space4) {
          sort(Labels.student, sheet.sorts.student.order, tip: sheet.sorts.student.tip, to: sheet.sorts.nextName)
          Spacer(minLength: 0)
          sort(Labels.overall, arrow, tip: sheet.sorts.overallTip, to: sheet.sorts.nextOverall)
        }
      }
    }
    .padding(.horizontal, Look.space3)
    .padding(.vertical, Look.space2)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .background(Look.bg)
    .overlay(alignment: .trailing) { Look.border.frame(width: 2) }
    .overlay(alignment: .bottom) { Look.border.frame(height: 2) }
  }

  /// ▲ for lowest first, ▼ for highest.
  private var arrow: String {
    switch model.choices?.order {
    case .overallLow: "▲"
    case .overallHigh: "▼"
    default: ""
    }
  }

  private func rubrics(_ chosen: Door.RubricColumns) -> some View {
    Picker(
      Labels.rubricColumns,
      selection: Binding {
        chosen
      } set: { columns in
        guard let classId = desk.classId else { return }
        Task { try? await desk.door.setRubricColumns(classId, columns: columns) }
      }
    ) {
      Text(Labels.rubricsByCompetency).tag(Door.RubricColumns.competencies)
      Text(Labels.rubricsByCriterion).tag(Door.RubricColumns.criteria)
    }
    .labelsHidden()
    .controlSize(.small)
    .fixedSize()
  }

  /// A sort button: its name, and beside or under it how the rows are sorted now.
  private func sort(_ name: String, _ order: String, tip: String, to next: Rules.RowOrder) -> some View {
    Button {
      model.sort(next)
    } label: {
      let isArrow = order == "▲" || order == "▼"
      VStack(alignment: .leading, spacing: 0) {
        HStack(spacing: 2) {
          Text(name).foregroundStyle(Look.text2)
          if isArrow { Text(order).font(.system(size: Look.text2xs)).foregroundStyle(Look.active) }
        }
        if !isArrow, !order.isEmpty { Text(order).fontWeight(.medium).foregroundStyle(Look.text3) }
      }
      .font(.system(size: 12, weight: .semibold))
      .lineLimit(1)
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .help(tip)
  }
}
