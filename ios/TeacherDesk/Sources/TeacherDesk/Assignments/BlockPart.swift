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
  /// As a page's heading is, between Look.textXl and Look.text2xl: the web's 1.3125rem.
  private static let name: CGFloat = 21

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      heading
      BlockMembers(block: block, id: id, model: model)
      if let sound = block.sound { CardPlayer(sound: sound, cell: cell, model: model) }
      if block.isWaiting {
        Text(Labels.groupWaits).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
          .fixedSize(horizontal: false, vertical: true)
      } else {
        VStack(alignment: .leading, spacing: Look.space3) {
          ForEach(block.rows, id: \.rowId, content: row)
          if !block.extra.isEmpty { extra }
        }
        .padding(.leading, Look.space5)
      }
      HStack(alignment: .top, spacing: Look.space3) {
        OverallComment(block: block, cell: cell, model: model, at: at) {
          (model.grading[id] ?? open).goOn(from: block, in: id, model, at)
        }
        if block.returns != .off { returning }
      }
      .padding(.leading, Look.space5)
    }
    .padding(Look.space4)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(block.name)
  }

  private var heading: some View {
    HStack(alignment: .top, spacing: Look.space4) {
      Wrapping(across: Look.space4, down: Look.space2) {
        Text(block.name).font(.system(size: Self.name, weight: .bold)).accessibilityAddTraits(.isHeader)
          .frame(minHeight: 28)
        BlockMarks(block: block)
        if !block.isGroup {
          StatusSwitch(cell: cell, status: block.status, label: Labels.status, model: model)
        }
        if !block.under.isEmpty {
          Text(block.under).font(.system(size: Look.textSm, weight: .medium)).foregroundStyle(Look.text2)
            .frame(minHeight: 28)
        }
        BlockApart(block: block, id: id, model: model)
        BlockWork(block: block, id: id, model: model)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      if !open.fills.isEmpty, !block.isWaiting { fill }
    }
  }

  /// Gives every row of the block one level, or clears them.
  private var fill: some View {
    HouseMenu {
      ForEach(open.fills, id: \.key) { level in Button(level.name) { model.fill(cell, level.key) } }
      Divider()
      Button(Labels.clear) { model.fill(cell, nil) }
    } label: {
      Image(systemName: "chevron.down").font(.system(size: 9, weight: .bold))
        .frame(width: 32, height: 20)
        .onSurface(Look.radiusSm, edge: Look.border)
        .contentShape(.rect)
    }
    .menuKind(.bare).menuIndicator(.hidden).fixedSize()
    .frame(height: 28)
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
    .buttonStyle(.main)
    .disabled(isWaiting)
    .accessibilityLabel("\(isWaiting ? Labels.returning : Labels.returnOne), \(block.called)")
    .frame(width: 136, height: 36, alignment: .trailing)
    .opacity(block.returns == .none ? 0 : 1)
    .allowsHitTesting(block.returns != .none)
    .accessibilityHidden(block.returns == .none)
  }

  /// The competencies on the work that the rubric doesn't score, each on the four levels.
  private var extra: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      Text(Labels.notInRubric)
        .font(.system(size: Look.textSm, weight: .medium)).foregroundStyle(Look.text2)
        .accessibilityAddTraits(.isHeader)
      ForEach(block.extra, id: \.rowId, content: row)
    }
    .padding(.top, Look.space3)
    .overlay(alignment: .top) { Look.dividerSubtle.frame(height: 1) }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.notInRubric)
  }

  @ViewBuilder private func row(_ row: Rules.CardRow) -> some View {
    if row.note.isEmpty, let line = row.line {
      linePart(row, line)
    } else {
      VStack(alignment: .leading, spacing: Look.space3) {
        HStack(spacing: Look.space1) {
          Text(row.name).fontWeight(.bold)
          Text(row.note).fontWeight(.medium).foregroundStyle(Look.text2)
        }
        if let line = row.line { linePart(row, line) }
        if !row.noLine.isEmpty { Text(row.noLine).foregroundStyle(Look.text2) }
        if !row.ownNote.isEmpty { Text(row.ownNote).fontWeight(.medium).foregroundStyle(Look.text2) }
        ForEach(row.own, id: \.studentId) { linePart(row, $0) }
      }
      .font(.system(size: Look.textSm))
      .padding(Look.space3)
      .background(Look.overlayHover, in: .rect(cornerRadius: 10))
    }
  }

  private func linePart(_ row: Rules.CardRow, _ line: Rules.CardLine) -> some View {
    LinePart(row: row, line: line, open: open, id: id, model: model, at: at).equatable()
  }
}

/// A level given to one student draws only their block again.
extension BlockPart: @MainActor Equatable {
  static func == (was: BlockPart, now: BlockPart) -> Bool {
    was.block == now.block && was.id == now.id && was.model === now.model && was.open.fills == now.open.fills
      && was.open.checklistsOpen == now.open.checklistsOpen
  }
}

extension Rules.WorkBlock {
  /// Down the block, as the keyboard goes.
  var everyRow: [Rules.CardRow] { rows + extra }
}
