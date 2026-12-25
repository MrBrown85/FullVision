import SwiftUI
import TeacherKit

private typealias Labels = Rules.AssignmentsLabels

/// One student's, pair's or group's block on work marked with levels: a row for each criterion or competency
/// (web/grading/BlockOf.tsx).
struct BlockPart: View {
  let block: Rules.WorkBlock
  let open: Rules.OpenCard
  let id: Door.AssessmentId
  let model: AssignmentsModel
  let at: FocusState<CardFocus?>.Binding

  private var cell: Door.Cell { model.cell(id, block.studentId) }

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      heading
      BlockPeople(block: block, id: id, model: model)
      if block.isWaiting {
        Text(Labels.groupWaits).foregroundStyle(Look.text2).fixedSize(horizontal: false, vertical: true)
      }
      ForEach(block.rows, id: \.rowId) { row($0) }
      if !block.extra.isEmpty {
        VStack(alignment: .leading, spacing: Look.space2) {
          Text(Labels.notInRubric).font(.system(size: Look.textXs, weight: .semibold)).foregroundStyle(Look.text2)
            .accessibilityAddTraits(.isHeader)
          ForEach(block.extra, id: \.rowId) { row($0, isExtra: true) }
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel(Labels.notInRubric)
      }
      HStack(alignment: .top, spacing: Look.space2) {
        OverallComment(block: block, cell: cell, model: model, at: at) { open.goOn(from: block, in: id, model, at) }
        if block.returns != .off { returning }
      }
    }
    .padding(Look.space3)
    .background { RoundedRectangle(cornerRadius: Look.radius).fill(Look.bg).strokeBorder(Look.dividerSubtle) }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(block.name)
  }

  private var heading: some View {
    HStack(spacing: Look.space2) {
      Text(block.name).font(.system(size: Look.textMd, weight: .bold)).accessibilityAddTraits(.isHeader)
      BlockMarks(block: block, id: id, model: model)
      Spacer(minLength: 0)
      if !block.isGroup {
        StatusSwitch(cell: cell, status: block.status, label: Labels.status, model: model)
        if !block.under.isEmpty { Text(block.under).font(.system(size: Look.textXs)).foregroundStyle(Look.text2) }
      }
      if !open.fills.isEmpty, !block.isWaiting { fill }
    }
  }

  /// Gives every row of the block one level, or clears them.
  private var fill: some View {
    Menu {
      ForEach(open.fills, id: \.key) { level in Button(level.name) { model.fill(cell, level.key) } }
      Divider()
      Button(Labels.clear) { model.fill(cell, nil) }
    } label: {
      Image(systemName: "arrow.down.to.line")
    }
    .menuStyle(.button).buttonStyle(.borderless).menuIndicator(.hidden).fixedSize()
    .help(Labels.fillRow)
    .accessibilityLabel(Labels.fillRow)
  }

  /// Its place is there whether or not it is, so nothing jumps.
  private var returning: some View {
    let isWaiting = block.returns == .wait
    return Button(isWaiting ? Labels.returning : Labels.returnOne, systemImage: "paperplane") {
      at.wrappedValue = nil  // What is typed is saved first, and goes with it.
      model.giveBack(cell, block.called)
    }
    .disabled(isWaiting)
    .accessibilityLabel("\(isWaiting ? Labels.returning : Labels.returnOne), \(block.called)")
    .frame(width: 120, alignment: .trailing)
    .opacity(block.returns == .none ? 0 : 1)
    .allowsHitTesting(block.returns != .none)
    .accessibilityHidden(block.returns == .none)
  }

  @ViewBuilder private func row(_ row: Rules.CardRow, isExtra: Bool = false) -> some View {
    if row.note.isEmpty, let line = row.line {
      linePart(row, line, isExtra)
    } else {
      VStack(alignment: .leading, spacing: Look.space1) {
        HStack(spacing: Look.space2) {
          Text(row.name).fontWeight(.semibold)
          Text(row.note).font(.system(size: Look.textXs)).foregroundStyle(Look.text2)
        }
        if let line = row.line { linePart(row, line, isExtra) }
        if !row.noLine.isEmpty { Text(row.noLine).foregroundStyle(Look.text2) }
        if !row.ownNote.isEmpty { Text(row.ownNote).font(.system(size: Look.textXs)).foregroundStyle(Look.text2) }
        ForEach(row.own, id: \.studentId) { linePart(row, $0, isExtra) }
      }
    }
  }

  private func linePart(_ row: Rules.CardRow, _ line: Rules.CardLine, _ isExtra: Bool) -> some View {
    LinePart(row: row, line: line, open: open, id: id, model: model, at: at, isExtra: isExtra)
  }
}
