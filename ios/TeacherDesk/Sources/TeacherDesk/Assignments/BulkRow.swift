import SwiftUI
import TeacherKit
import UniformTypeIdentifiers

private typealias Labels = Rules.AssignmentsLabels

/// One assessment, each of its boxes saved as it is changed or left (web/bulk/BulkRowOf.tsx).
struct BulkRow: View {
  let row: Rules.BulkLine
  let table: Rules.BulkTable
  let widths: BulkWidths
  let beside: (above: Door.AssessmentId?, below: Door.AssessmentId?)
  let model: BulkModel
  @State private var height: CGFloat = 0
  @State private var isGiving = false

  /// Every box of a row is this tall, so that they line up.
  private static let line: CGFloat = 24

  private var name: String { row.title.isEmpty ? "Untitled" : row.title }
  private var landing: Landing.How? { model.page.landing.flatMap { $0.on == .card(row.id) ? $0.how : nil } }

  var body: some View {
    HStack(alignment: .top, spacing: 0) {
      handle.frame(width: BulkWidths.handle, height: Self.line, alignment: .leading)
      Toggle(
        "Select \(name)",
        isOn: Binding {
          row.isTicked
        } set: {
          model.tick(row.id, $0, isRun: NSEvent.modifierFlags.contains(.shift))
        }
      )
      .toggleStyle(.checkbox).labelsHidden()
      .frame(width: BulkWidths.tick, height: Self.line, alignment: .leading)
      ForEach(table.columns) { column in
        cell(column.id).frame(minHeight: Self.line).padding(.trailing, Look.space2).frame(
          width: widths.of(column.id), alignment: .leading)
      }
      Button(Labels.open) { model.page.desk.editAssessment(row.id) }
        .buttonStyle(.plain).foregroundStyle(Look.link)
        .frame(height: Self.line)
        .accessibilityLabel("\(Labels.open) \(name)")
      Spacer(minLength: 0)
    }
    .controlSize(.small)
    .font(.system(size: Look.textSm))
    .padding(Look.space2)
    .background(row.isTicked ? Look.activeLight : .clear)
    .modifier(LandingLine(how: landing))
    .onGeometryChange(for: CGFloat.self) {
      $0.size.height
    } action: {
      height = $0
    }
    .onDrop(of: [MovedWork.type], delegate: BulkDrop(id: row.id, height: height, model: model))
  }

  /// The row is dragged by this, or moved a place by ↑ and ↓ on it. Not while the list is sorted.
  @ViewBuilder private var handle: some View {
    if table.sorted.isEmpty {
      Grip(moved: .work(row.id, isLoose: false), model: model.page)
        .focusable()
        .onKeyPress(keys: [.upArrow, .downArrow]) { press in
          let isDown = press.key == .downArrow
          guard let to = isDown ? beside.below : beside.above else { return .handled }
          model.move(row.id, beside: to, isAfter: isDown)
          return .handled
        }
        .accessibilityHidden(false)
        .accessibilityLabel("Move \(name) (Up or Down arrow)")
    }
  }

  @ViewBuilder private func cell(_ column: String) -> some View {
    switch column {
    case "title":
      HStack(spacing: Look.space1) {
        if row.isDraft { Chip(words: Labels.draft) }
        LeftBox(name: Labels.title, saved: row.title, again: model.refused) {
          let title = String($0.trimmingCharacters(in: .whitespaces).prefix(200))
          if title.isEmpty { return false }
          model.change(row.id, .title, to: title)
          return true
        }
        .help(row.title)
      }
    case "module": pick(Labels.module, table.rowModules, row.module) { model.change(row.id, .module, to: $0) }
    case "category": category
    case "assigned":
      under(row.seen) {
        DayBox(name: Labels.dateAssigned, day: row.assigned) { model.change(row.id, .assigned, to: $0) }
      }
    case "due":
      under(row.early, isWarning: true) {
        DayBox(name: Labels.dueDate, day: row.due, canClear: true) { model.change(row.id, .due, to: $0) }
      }
    case "factor": under(row.share) { factor }
    case "scoring": Text(row.scoring).lineLimit(1).help(row.scoring)
    case "sends": pick(Labels.studentsSend, table.sends, row.sends) { model.change(row.id, .sends, to: $0) }
    default: late
    }
  }

  private var category: some View {
    HStack(spacing: Look.space1) {
      if let colour = Look.given(row.colour) {
        Circle().fill(Color(nsColor: colour)).frame(width: 8, height: 8)
      }
      let none = Rules.BulkOffer.of(id: "", name: Labels.choose)
      pick(Labels.category, row.category.isEmpty ? [none] + table.rowCategories : table.rowCategories, row.category) {
        if !$0.isEmpty { model.change(row.id, .category, to: $0) }
      }
    }
  }

  private func pick(
    _ name: String, _ offers: [Rules.BulkOffer], _ chosen: String, _ choose: @escaping (String) -> Void
  ) -> some View {
    Picker(
      name,
      selection: Binding {
        chosen
      } set: {
        if $0 != chosen { choose($0) }
      }
    ) { ForEach(offers) { Text($0.name).tag($0.id) } }
    .labelsHidden()
  }

  private func under(_ words: String, isWarning: Bool = false, @ViewBuilder _ box: () -> some View) -> some View {
    VStack(alignment: .leading, spacing: 2) {
      box().frame(minHeight: Self.line)
      if !words.isEmpty {
        Text(words).font(.system(size: Look.text2xs)).foregroundStyle(isWarning ? Look.danger : Look.text2)
          .lineLimit(1).help(words)
      }
    }
  }

  @ViewBuilder private var factor: some View {
    if !row.factor.isEmpty {
      HStack(spacing: 2) {
        LeftBox(name: Labels.factor, saved: row.factor, again: model.refused) {
          model.typed($0, factorOf: row)
          return true
        }
        .frame(width: 40)
        Stepper(Labels.factor) {
          model.step(row, by: 1)
        } onDecrement: {
          model.step(row, by: -1)
        }
        .labelsHidden()
      }
    }
  }

  /// Until a Day… saves nothing until a day is given.
  private var late: some View {
    under(row.isClosed ? Labels.closed : "", isWarning: true) {
      if isGiving {
        GiveDay(name: Labels.lastDay, first: row.due) {
          isGiving = false
          if let day = $0 { model.change(row.id, .until, to: day) }
        }
      } else if !row.late.isEmpty {
        Menu(row.late) {
          ForEach(row.lateChoices) { choice in
            Button(choice.name) {
              if choice.id == "until" { isGiving = true } else { model.change(row.id, .late, to: choice.id) }
            }
          }
        }
        .menuStyle(.button)
        .accessibilityLabel(row.lateSpoken)
      }
    }
  }
}

/// A box that saves as it is left, by Return, Tab or a press elsewhere. Escape puts back what was there.
struct LeftBox: View {
  let name: String
  let saved: String
  /// Shows what is saved again when this goes up.
  let again: Int
  /// Answers whether it took it.
  let leave: (String) -> Bool
  @State private var typed = ""
  @FocusState private var isIn: Bool

  var body: some View {
    TextField(name, text: $typed)
      .labelsHidden()
      .textFieldStyle(.roundedBorder)
      .focused($isIn)
      .onSubmit(end)
      .onExitCommand { typed = saved }
      .onChange(of: isIn) { _, now in if !now { end() } }
      .onChange(of: saved, initial: true) { typed = saved }
      .onChange(of: again) { if !isIn { typed = saved } }
  }

  private func end() { if typed != saved, !leave(typed) { typed = saved } }
}

/// Over a row: its top half is before it, and its bottom half after.
private struct BulkDrop: DropDelegate {
  let id: Door.AssessmentId
  let height: CGFloat
  let model: BulkModel

  func validateDrop(info: DropInfo) -> Bool { if case .work = model.page.moved { true } else { false } }

  func dropUpdated(info: DropInfo) -> DropProposal? {
    guard case .work(let own, _) = model.page.moved, own != id else {
      model.page.land(on: nil)
      return DropProposal(operation: .cancel)
    }
    model.page.land(on: Landing(on: .card(id), how: info.location.y < height / 2 ? .before : .after))
    return DropProposal(operation: .move)
  }

  func dropExited(info: DropInfo) { model.page.land(on: nil) }

  func performDrop(info: DropInfo) -> Bool {
    guard case .work(let own, _) = model.page.moved, let landing = model.page.landing else { return false }
    model.page.land(on: nil)
    model.page.moved = nil
    model.move(own, beside: id, isAfter: landing.how == .after)
    return true
  }
}
