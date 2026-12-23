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
    Self.wire(grid, to: model, desk)
    return grid
  }

  /// Gives the grid's presses to the page, and the page's answers to the grid.
  static func wire(_ grid: GridScroll, to model: GradebookModel, _ desk: Desk) {
    // The page answers in its own time. Once it has, the grid shows what changed and the next key has its turn.
    let after = { [weak grid] in
      model.inTurn {
        if let grid, let shown = model.shown { grid.show(shown, over: model.over) }
        grid?.settle()
      }
    }
    grid.onChoose = { place in model.choose(place) }
    grid.onOpen = { id in desk.place = .student(id) }
    grid.titleAt = { x, up in await model.title(at: x, up: up, desk) }
    grid.percentOf = { text in await model.percent(text, desk) }
    grid.onUndo = { model.undo(desk) }
    grid.onRedo = { model.redo(desk) }
    grid.cards.card = { student in await model.nameCard(student, desk) }
    grid.averages.card = { column in await model.averageCard(column, desk) }
    grid.onAverage = { column in model.pressAverage(column, desk) }
    grid.onEscape = { model.results.close() }
    model.results.giveBack = { [weak grid] in grid?.window?.makeFirstResponder(grid?.opener) }
    model.leaveBox = { [weak grid] in grid?.field?.leave() }
    grid.canUndo = { model.hasUndo }
    grid.onHeadingKey = { [weak grid] key in model.inTurn { await grid?.goAlong(key, desk.door.rules) } }
    for handle in grid.edges {
      let edge = handle.edge
      handle.onMove = { size in model.drag(edge, to: size, desk) }
      handle.onKeep = { size in model.keep(edge, at: size, desk) }
      handle.onStep = { step in model.step(edge, by: step, desk) }
    }
    grid.onKey = { [weak grid] key, shift in
      model.press(key, shift: shift, desk) { back in grid?.leave(back: back) }
      after()
    }
    grid.onType = { key in
      model.type(key, desk)
      after()
    }
    grid.onBoxEnd = { text, isTyped, key in
      model.endBox(text, isTyped: isTyped, key: key.name, shift: key.shift, desk)
      after()
    }
    grid.onTypeDown = { [weak grid] column in
      grid?.isBusy = true
      model.typeDown(column, desk)
      after()
    }
    grid.menus = menus(model, desk) { [weak grid] in
      // Edit Score opens the box: a key pressed before it has waits for it.
      grid?.isBusy = true
      after()
    }
  }

  private static func menus(_ model: GradebookModel, _ desk: Desk, after: @escaping () -> Void) -> GridMenus {
    GridMenus(
      cell: { place in await model.cellMenu(at: place, desk) },
      cellChose: { action, place in
        model.choose(action, at: place, desk)
        after()
      },
      title: { column in
        guard let work = model.work(under: column, desk) else { return MenuAsked() }
        return await model.titleMenu(work, desk)
      },
      titleChose: { action, column in
        guard let work = model.work(under: column, desk) else { return }
        Task {
          // Edit Assessment Details is today's page, until the new one is built.
          if await model.choose(action, on: work, desk) { NSWorkspace.shared.open(work.details) }
        }
      },
      page: { column in
        if let work = model.work(under: column, desk) { NSWorkspace.shared.open(work.page) }
      },
      returns: { column in
        if let work = model.work(under: column, desk) { model.askReturn(work, desk) }
      },
      name: { student in
        guard let row = model.nameRow(student, desk) else { return MenuAsked() }
        return await model.nameMenu(row, desk)
      },
      nameChose: { id, student in
        if let row = model.nameRow(student, desk) { model.choose(name: id, on: row, desk) }
      })
  }

  func updateNSView(_ grid: GridScroll, context: Context) {
    let view = Rules.GradebookLabels.self
    grid.cells.label = shown.layout.isScores ? view.scores : view.competencies
    grid.show(shown, over: model.over)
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
