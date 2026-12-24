import SwiftUI
import TeacherKit

private typealias Labels = Rules.ClassSettingsLabels

/// The categories to type. One that holds work asks where the work goes before it is deleted
/// (features/class-settings/web/CategoryRows.tsx).
struct CategoryRows: View {
  let model: GradingModel
  let now: Rules.GradingNow
  @FocusState private var focus: Door.CategoryId?

  var body: some View {
    VStack(spacing: Look.space2) {
      ForEach(Array(now.categories.enumerated()), id: \.element.category.id) { at, row in
        if let moving = model.moving, moving.id == row.category.id {
          MoveWork(model: model, row: row, says: moving.says)
        } else {
          CategoryRow(model: model, row: row, modes: now.modes, focus: $focus) { place(row.category.id, at + $0) }
            .dropDestination(for: String.self) { ids, _ in
              guard let id = ids.first, now.categories.contains(where: { $0.category.id.rawValue == id }) else {
                return false
              }
              place(Door.CategoryId(rawValue: id), at)
              return true
            }
        }
      }
    }
    // Edit puts the keyboard in the first name.
    .onAppear { focus = now.categories.first?.category.id }
  }

  private func place(_ id: Door.CategoryId, _ at: Int) {
    model.change { try await $0.placeCategory($1, id: id, at: Double(at)) }
  }
}

private struct CategoryRow: View {
  let model: GradingModel
  let row: Rules.CategoryNow
  let modes: [String]
  let focus: FocusState<Door.CategoryId?>.Binding
  let onPlace: (Int) -> Void
  /// Emptied, it counts as 0 and stays empty while it is typed in.
  @State private var weight: String?
  @FocusState private var isWeighing: Bool

  var body: some View {
    let category = row.category
    let name = category.name.isEmpty ? Labels.unnamed : category.name
    HStack(spacing: Look.space2) {
      Image(systemName: "line.3.horizontal")
        .foregroundStyle(Look.text2)
        .frame(width: 24, height: 28)
        .contentShape(.rect)
        .draggable(category.id.rawValue)
        .focusable()
        .onKeyPress(.upArrow) { place(-1) }
        .onKeyPress(.downArrow) { place(1) }
        .accessibilityElement()
        .accessibilityLabel("\(Labels.moveCategory): \(name)")
        .accessibilityAdjustableAction { onPlace($0 == .increment ? 1 : -1) }
      TextField(Labels.categoryName, text: model.name(of: category.id), prompt: Text(Labels.categoryName))
        .labelsHidden()
        .focused(focus, equals: category.id)
      TextField(
        Labels.weightPercent,
        text: Binding {
          weight ?? category.weight.formatted(.number.grouping(.never))
        } set: {
          guard isWeighing else { return }
          weight = $0
          model.weigh(category.id, $0)
        }
      )
      .labelsHidden()
      .monospacedDigit()
      .frame(width: 60)
      .focused($isWeighing)
      .onChange(of: isWeighing) { _, isIn in if !isIn { weight = nil } }
      Text("%")
      Picker("\(name) \(Labels.calculation)", selection: mode) {
        ForEach(Array(zip(Door.CategoryMode.allCases, modes)), id: \.0) { Text($1).tag($0) }
      }
      .labelsHidden()
      .frame(width: 200)
      Button {
        model.remove(row)
      } label: {
        Image(systemName: "xmark")
      }
      .buttonStyle(.borderless)
      .accessibilityLabel("\(Labels.deleteCategory): \(name)")
    }
    .textFieldStyle(.roundedBorder)
  }

  private func place(_ by: Int) -> KeyPress.Result {
    onPlace(by)
    return .handled
  }

  private var mode: Binding<Door.CategoryMode> {
    Binding {
      row.category.mode
    } set: { mode in
      model.set(row.category.id) { $0.mode = mode }
    }
  }
}

private struct MoveWork: View {
  let model: GradingModel
  let row: Rules.CategoryNow
  let says: String
  @State private var chosen: Door.CategoryId?

  var body: some View {
    let to = chosen ?? row.others.first?.id
    Notice {
      HStack(spacing: Look.space2) {
        Text(says)
        Picker(
          Labels.moveTo,
          selection: Binding {
            to
          } set: {
            chosen = $0
          }
        ) { ForEach(row.others) { Text($0.name).tag(Door.CategoryId?.some($0.id)) } }
        .labelsHidden()
        .fixedSize()
        Button(Labels.cancel) { model.stopMoving() }
        Button(Labels.moveAndDelete) { if let to { model.moveAndDelete(row.category.id, to: to) } }
      }
    }
  }
}
