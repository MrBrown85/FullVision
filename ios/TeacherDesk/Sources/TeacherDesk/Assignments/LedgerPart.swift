import SwiftUI
import TeacherKit

private typealias Labels = Rules.AssignmentsLabels

/// Points or Complete/Incomplete work: a row for each student, how far marking has come over them, and for points how the
/// scores stand (web/grading/Ledger.tsx).
struct LedgerPart: View {
  let open: Rules.OpenCard
  let id: Door.AssessmentId
  let isPoints: Bool
  let model: AssignmentsModel
  let at: FocusState<CardFocus?>.Binding
  let keys: CardKeyboard
  /// "Set Unmarked to Missing", and to Complete or full marks.
  @State private var sets: [String] = []

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      if !open.tally.isEmpty { tally }
      LazyVStack(alignment: .leading, spacing: Look.space1) {
        ForEach(open.blocks, id: \.[in: keys.card]) { block in
          LedgerRow(block: block, open: open, id: id, isPoints: isPoints, model: model, at: at, keys: keys)
          BlockPeople(block: block, id: id, model: model).padding(.leading, Look.space6)
        }
      }
      if !open.figures.isEmpty { HStack(spacing: Look.space4) { figures(open.figures) } }
    }
    .font(.system(size: Look.textSm))
    .task { sets = (try? await model.rules.cardUnmarkedNames(model.classId, assessmentId: id)) ?? [] }
  }

  private var tally: some View {
    Wrapping(across: Look.space4, down: Look.space2) {
      figures(open.tally)
      Button(Labels.classResults) { model.results(of: id) }.buttonStyle(.plain).foregroundStyle(Look.link)
      ForEach(Array(sets.enumerated()), id: \.offset) { index, name in
        Button(name) {
          model.act { [classId = model.classId, id] in
            try await $0.cardUnmarkedSet(classId, assessmentId: id, to: index == 0 ? .missing : .full, isSure: $1)
          }
        }
        .controlSize(.small)
      }
    }
  }

  private func figures(_ figures: [Rules.WorkFigure]) -> some View {
    ForEach(figures, id: \.name) { Text("\(Text($0.value).bold()) \($0.name)") }
  }
}

/// One student's, or group's: name, mark, status and Overall Comment.
private struct LedgerRow: View {
  let block: Rules.WorkBlock
  let open: Rules.OpenCard
  let id: Door.AssessmentId
  let isPoints: Bool
  let model: AssignmentsModel
  let at: FocusState<CardFocus?>.Binding
  let keys: CardKeyboard
  @Environment(\.isNarrowPage) private var isNarrow
  /// What the score being typed would come to.
  @State private var typed: Door.ScoreBox?

  private static let statusKeys: [Character: Door.Status] = ["l": .late, "e": .excused, "n": .missing]

  private var cell: Door.Cell { model.cell(id, block.studentId) }
  private var box: CardBox { CardBox(cell: cell, what: .score(called: block.called)) }
  private var focus: CardFocus { isPoints ? .box(box) : .row(block.studentId, nil) }

  var body: some View {
    // In a narrow window the comment has a line of its own, and so has the name.
    let row =
      isNarrow
      ? AnyLayout(VStackLayout(alignment: .leading, spacing: Look.space1))
      : AnyLayout(HStackLayout(spacing: Look.space3))
    row {
      HStack(spacing: Look.space2) {
        Text(block.name).font(.system(size: Look.textBase, weight: .medium)).lineLimit(1).help(block.name)
        BlockMarks(block: block, id: id, model: model)
      }
      .frame(width: isNarrow ? nil : 250, alignment: .leading)
      HStack(spacing: Look.space3) {
        if isPoints { score } else { marks }
        if !block.isGroup { StatusSwitch(cell: cell, status: block.status, label: Labels.status, model: model) }
      }
      OverallComment(block: block, cell: cell, model: model, at: at, keys: keys) {
        open.goOn(from: block, in: id, model, at, keys)
      }
    }
    .padding(.vertical, 2)
    .background {
      if !isPoints {
        Color.clear.contentShape(.rect).focusable().modifier(TakesKeyboard(place: focus, at: at, keys: keys))
          .onKeyPress(phases: .down) { keyed($0) }
          .accessibilityLabel(block.name)
      }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(block.name)
  }

  // MARK: Points

  /// The percent follows as the score is typed. L, E and N set a status.
  private var score: some View {
    let text = model.boxes.text(in: box, saved: block.score)
    let now = model.boxes.isTyped(box) ? typed : nil
    return HStack(spacing: Look.space1) {
      TextField(
        "Score for \(block.name)",
        // Read as it is asked for: with the text as last drawn, Return right behind a figure put the old score back.
        text: Binding {
          model.boxes.text(in: box, saved: block.score)
        } set: {
          type($0)
        }
      )
      .labelsHidden()
      .accessibilityLabel("Score for \(block.name)")
      .textFieldStyle(.roundedBorder)
      .multilineTextAlignment(.trailing)
      .frame(width: 64)
      .modifier(TakesKeyboard(place: .box(box), at: at, keys: keys))
      .disabled(block.isLocked)
      .onSubmit { step(1) }
      .onKeyPress(.downArrow) { step(1) }
      .onKeyPress(.upArrow) { step(-1) }
      .onKeyPress(phases: .down) { statusKeyed($0) }
      .onExitCommand {
        model.boxes.putBack(box)
        at.wrappedValue = nil
      }
      Text("/ \(block.outOf)").foregroundStyle(Look.text2)
      Text(now?.factored ?? block.factored).foregroundStyle(Look.text2)
      Text(now?.percent ?? block.percent).fontWeight(.semibold).monospacedDigit().frame(width: 52, alignment: .trailing)
    }
    .fixedSize()
    .task(id: text) {
      guard model.boxes.isTyped(box) else { return typed = nil }
      let now = try? await model.rules.cardScoreTyped(cell, text: text)
      if !Task.isCancelled { typed = now }
    }
  }

  /// Taken before the box has it: a box come to has its score selected, and the letter would take the score's place.
  private func statusKeyed(_ press: KeyPress) -> KeyPress.Result {
    guard !block.isGroup, press.modifiers.isDisjoint(with: [.command, .control, .option]),
      let status = press.characters.lowercased().first.flatMap({ Self.statusKeys[$0] })
    else { return .ignored }
    give(status)
    return .handled
  }

  /// A letter that came without its key, as by dictation, is no part of the score either.
  private func type(_ text: String) {
    guard !block.isGroup, let status = text.lowercased().compactMap({ Self.statusKeys[$0] }).first
    else { return model.boxes.type(text, in: box, saved: block.score) }
    give(status)
  }

  private func give(_ status: Door.Status) {
    model.boxes.leave(box)
    model.setStatus(status, on: cell)
    if status != .late, block.status != status { step(1) }
  }

  // MARK: Complete/Incomplete

  private var marks: some View {
    HStack(spacing: 2) {
      ForEach([true, false], id: \.self) { isComplete in
        let isOn = block.complete == isComplete
        Button {
          if !RepeatPress.isNow { model.complete(isComplete, on: cell) }
        } label: {
          Label(
            isComplete ? Labels.markComplete : Labels.markIncomplete, systemImage: isComplete ? "checkmark" : "xmark"
          )
          .font(.system(size: Look.textSm, weight: isOn ? .bold : .medium))
          .foregroundStyle(isOn ? Look.onMark : Look.text)
          .padding(.horizontal, Look.space2)
          .frame(minHeight: 24)
          .background(isOn ? isComplete ? Look.mark3 : Look.mark1 : .clear, in: .rect(cornerRadius: Look.radiusXs))
          .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(isOn ? .isSelected : [])
      }
    }
    .padding(2)
    .background(Look.segTrack, in: .rect(cornerRadius: Look.radiusSm))
    .disabled(block.isLocked)
    .opacity(block.isLocked ? 0.5 : 1)
    .fixedSize()
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.mark)
  }

  /// C and I mark a row and go down, and L is Late.
  private func keyed(_ press: KeyPress) -> KeyPress.Result {
    if case .row(let student, nil) = keys.bound(from: focus),
      let next = open.blocks.first(where: { $0.studentId == student })
    {
      return LedgerRow(block: next, open: open, id: id, isPoints: isPoints, model: model, at: at, keys: keys)
        .marked(press)
    }
    return marked(press)
  }

  private func marked(_ press: KeyPress) -> KeyPress.Result {
    guard press.modifiers.isDisjoint(with: [.command, .control, .option]) else { return .ignored }
    switch (press.key, press.characters.lowercased()) {
    case (.downArrow, _): return step(1)
    case (.upArrow, _): return step(-1)
    case (_, "l") where !block.isGroup: model.setStatus(.late, on: cell)
    case (_, "c") where !block.isLocked, (_, "i") where !block.isLocked:
      model.complete(press.characters.lowercased() == "c", on: cell)
      return step(1)
    default: return .ignored
    }
    return .handled
  }

  /// To the next open row, or the one before. A box that is gone to has its score selected.
  @discardableResult
  private func step(_ by: Int) -> KeyPress.Result {
    model.boxes.leave(box)
    let rows = open.blocks.filter { !$0.isLocked || $0.studentId == block.studentId }
    guard let now = rows.firstIndex(where: { $0.studentId == block.studentId }) else { return .handled }
    guard rows.indices.contains(now + by) else { return .handled }
    let next = rows[now + by]
    let place = CardBox(cell: model.cell(id, next.studentId), what: .score(called: next.called))
    keys.go(to: isPoints ? .box(place) : .row(next.studentId, nil), of: next.studentId, at, model)
    return .handled
  }
}
