import SwiftUI
import TeacherKit

/// The AppKit grid in the page, with the corner over its names.
struct GridBox: NSViewRepresentable {
  let shown: GridShown
  let model: GradebookModel

  func makeNSView(context: Context) -> GridScroll {
    GridScroll(shown, model, corner: NSHostingView(rootView: GridCorner(model: model)))
  }

  func updateNSView(_ grid: GridScroll, context: Context) {
    let view = Rules.GradebookLabels.self
    grid.cells.label = shown.layout.isScores ? view.scores : view.competencies
    grid.show(shown, over: model.over)
    grid.isLocked = !context.environment.isEnabled
  }

  /// The page has been left: a score still being typed is saved, and so is one whose box was about to open. The grid is
  /// kept until then, because the box is on it.
  static func dismantleNSView(_ grid: GridScroll, coordinator: ()) {
    grid.field?.leave()
    Task {
      await grid.model.finish()
      withExtendedLifetime(grid) {}
    }
  }
}

/// Over the names: Newest First, the choice of rubric columns in Competencies, and the two ways to sort the rows.
struct GridCorner: View {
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
            Task { try? await model.desk.door.setNewestFirst(newest) }
          }
        )
        .toggleStyle(.housePress)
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
    // Never wider than the names, or it lies over the first heading.
    .frame(minWidth: 0, maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .background(Look.bg)
    .clipped()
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
    HousePicker(
      Labels.rubricColumns,
      selection: Binding {
        chosen
      } set: { columns in
        guard let classId = model.desk.classId else { return }
        Task { try? await model.desk.door.setRubricColumns(classId, columns: columns) }
      }
    ) {
      Text(Labels.rubricsByCompetency).tag(Door.RubricColumns.competencies)
      Text(Labels.rubricsByCriterion).tag(Door.RubricColumns.criteria)
    }
    .labelsHidden()
    .controlSize(.small)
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
    .buttonStyle(.bare)
    .help(tip)
  }
}
