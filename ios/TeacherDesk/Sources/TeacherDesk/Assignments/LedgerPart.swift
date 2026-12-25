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
  @Environment(\.cardRoom) private var room

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      if !open.tally.isEmpty {
        tally
        line
      }
      if !isPoints, !room.isNarrowLedger {
        headings
        line
      }
      LazyVStack(alignment: .leading, spacing: 0) {
        ForEach(open.blocks, id: \.[in: keys.card]) { block in
          VStack(alignment: .leading, spacing: 0) {
            LedgerRow(block: block, open: open, id: id, isPoints: isPoints, model: model, at: at, keys: keys)
            if let sound = block.sound {
              CardPlayer(sound: sound, cell: model.cell(id, block.studentId), model: model)
                .padding(EdgeInsets(top: 0, leading: Look.space4, bottom: Look.space3, trailing: Look.space4))
            }
            if !block.members.isEmpty || !block.separateFrom.isEmpty {
              VStack(alignment: .leading, spacing: Look.space2) {
                BlockMembers(block: block, id: id, model: model)
                BlockApart(block: block, id: id, model: model)
              }
              .padding(EdgeInsets(top: 0, leading: Look.space4, bottom: Look.space3, trailing: Look.space4))
            }
            line
          }
        }
      }
      if !open.figures.isEmpty {
        Wrapping(across: Look.space4, down: Look.space2, fillsLast: false) {
          ResultsLink(id: id, model: model)
          ForEach(open.figures, id: \.name) { Text("\($0.name) \(Text($0.value).bold())") }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, Look.space4)
        .padding(.vertical, Look.space3)
        .background(Look.overlayHover)
      }
    }
    .font(.system(size: Look.textSm))
    .task { sets = (try? await model.rules.cardUnmarkedNames(model.classId, assessmentId: id)) ?? [] }
  }

  private var line: some View { Look.dividerSubtle.frame(height: 1) }

  /// Each over its column, which is as wide as what is in it.
  private var headings: some View {
    HStack(spacing: Look.space3) {
      Text(Labels.student).frame(width: LedgerRow.name, alignment: .leading)
      CompleteSwitch(block: nil) { _ in }.hidden().overlay(alignment: .leading) { Text(Labels.mark) }
      LedgerRow.noStatus(model).overlay(alignment: .leading) { Text(Labels.status) }
      Text(Labels.overallComment).frame(maxWidth: .infinity, alignment: .leading)
    }
    .frame(height: 16)
    .font(.system(size: Look.textXs, weight: .bold))
    .foregroundStyle(Look.text2)
    .padding(.horizontal, Look.space4)
    .padding(.vertical, Look.space2)
    .accessibilityHidden(true)
  }

  private var tally: some View {
    let row =
      room.isNarrowLedger
      ? AnyLayout(VStackLayout(alignment: .leading, spacing: Look.space2))
      : AnyLayout(HStackLayout(spacing: Look.space4))
    return row {
      Wrapping(across: Look.space4, down: Look.space2) {
        ForEach(open.tally, id: \.name) { each in
          // The Average is said before its figure, as the figures under the rows are.
          if each.name == Labels.average {
            Text("\(each.name) \(Text(each.value).bold())")
          } else {
            Text("\(Text(each.value).bold()) \(each.name)")
          }
        }
        if !isPoints { ResultsLink(id: id, model: model) }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      HStack(spacing: Look.space4) {
        ForEach(Array(sets.enumerated()), id: \.offset) { index, name in
          Button(name) {
            model.act { [classId = model.classId, id] in
              try await $0.cardUnmarkedSet(classId, assessmentId: id, to: index == 0 ? .missing : .full, isSure: $1)
            }
          }
          .buttonStyle(SmallPill(isOn: index > 0, height: 28, round: 14))
        }
      }
      .fixedSize()
    }
    .padding(.horizontal, Look.space4)
    .padding(.vertical, Look.space3)
  }
}

/// Class Results, in an open card.
struct ResultsLink: View {
  let id: Door.AssessmentId
  let model: AssignmentsModel

  var body: some View {
    Button(Labels.classResults) { model.results(of: id) }
      .buttonStyle(.bare)
      .font(.system(size: Look.textSm, weight: .semibold))
      .foregroundStyle(Look.link)
  }
}

/// It again, over a card that is marked in levels, once the card has been read.
struct ResultsAtEnd: View {
  let id: Door.AssessmentId
  let model: AssignmentsModel

  var body: some View {
    if let open = model.grading[id], open.benchmark != nil || open.kind == .levels {
      ResultsLink(id: id, model: model).fixedSize()
    }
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
  @Environment(\.cardRoom) private var room
  /// What the score being typed would come to.
  @State private var typed: Door.ScoreBox?

  static let name: CGFloat = 240
  private static let statusKeys: [Character: Door.Status] = ["l": .late, "e": .excused, "n": .missing]

  private var cell: Door.Cell { model.cell(id, block.studentId) }
  private var box: CardBox { CardBox(cell: cell, what: .score(called: block.called)) }
  private var focus: CardFocus { isPoints ? .box(box) : .row(block.studentId, nil) }

  /// A group has no status of its own, and keeps the room of one.
  static func noStatus(_ model: AssignmentsModel) -> some View {
    StatusSwitch(
      cell: model.cell(Door.AssessmentId(rawValue: ""), Door.StudentId(rawValue: "")), status: nil, label: "",
      model: model
    )
    .hidden()
  }

  var body: some View {
    // In a narrow window the comment has a line of its own, and so has the name.
    let isNarrow = room.isNarrowLedger
    let row =
      isNarrow
      ? AnyLayout(VStackLayout(alignment: .leading, spacing: Look.space2))
      : AnyLayout(HStackLayout(spacing: Look.space3))
    row {
      HStack(spacing: Look.space2) {
        Text(block.name).font(.system(size: Look.textLg, weight: .bold)).lineLimit(1).help(block.name)
        BlockMarks(block: block)
        BlockWork(block: block, id: id, model: model)
      }
      .frame(width: isNarrow ? nil : Self.name, alignment: .leading)
      HStack(spacing: Look.space3) {
        if isPoints {
          score.frame(width: isNarrow ? nil : Self.name)
        } else {
          CompleteSwitch(block: block) { model.complete($0, on: cell) }
        }
        if !block.isGroup {
          StatusSwitch(cell: cell, status: block.status, label: Labels.status, model: model)
        } else if !isNarrow {
          Self.noStatus(model)
        }
      }
      OverallComment(block: block, cell: cell, model: model, at: at, keys: keys) {
        now.goOn(from: block, in: id, model, at, keys)
      }
    }
    .padding(.horizontal, Look.space4)
    .padding(.vertical, Look.space2)
    .frame(minHeight: 48)
    .contentShape(.focusEffect, .rect(cornerRadius: Look.radiusSm).inset(by: 2))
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

  private var now: Rules.OpenCard { model.grading[id] ?? open }

  // MARK: Points

  /// The percent follows as the score is typed. L, E and N set a status.
  private var score: some View {
    let text = model.boxes.text(in: box, saved: block.score)
    let now = model.boxes.isTyped(box) ? typed : nil
    return HStack(spacing: Look.space2) {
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
      .textFieldStyle(.plain)
      .font(.system(size: Look.textSm, weight: .bold))
      .multilineTextAlignment(.trailing)
      .padding(.horizontal, Look.space3)
      .frame(width: 60, height: 30)
      .background(at.wrappedValue == focus ? Look.surface : Look.controlFill, in: .rect(cornerRadius: Look.radiusSm))
      .overlay {
        if at.wrappedValue == focus { RoundedRectangle(cornerRadius: Look.radiusSm).strokeBorder(Look.active) }
      }
      .opacity(block.isLocked ? 0.45 : 1)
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
      Text("/ \(block.outOf)").font(.system(size: Look.textBase))
      Text(now?.factored ?? block.factored).foregroundStyle(Look.text2)
      Spacer(minLength: 0)
      Text(now?.percent ?? block.percent).font(.system(size: Look.textBase, weight: .semibold)).monospacedDigit()
        .fixedSize().frame(minWidth: 44, alignment: .leading)
    }
    .lineLimit(1)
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

  /// C and I mark a row and go down, and L is Late.
  private func keyed(_ press: KeyPress) -> KeyPress.Result {
    if case .row(let student, nil) = keys.bound(from: focus),
      let next = now.blocks.first(where: { $0.studentId == student })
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
    let rows = self.now.blocks.filter { !$0.isLocked || $0.studentId == block.studentId }
    guard let now = rows.firstIndex(where: { $0.studentId == block.studentId }) else { return .handled }
    guard rows.indices.contains(now + by) else { return .handled }
    let next = rows[now + by]
    let place = CardBox(cell: model.cell(id, next.studentId), what: .score(called: next.called))
    keys.go(to: isPoints ? .box(place) : .row(next.studentId, nil), of: next.studentId, at, model)
    return .handled
  }
}

/// Complete and Incomplete, one at a time.
private struct CompleteSwitch: View {
  /// None for a heading's room.
  let block: Rules.WorkBlock?
  let pick: (Bool) -> Void

  var body: some View {
    HStack(spacing: Look.space2) {
      ForEach([true, false], id: \.self) { isComplete in
        let isOn = block?.complete == isComplete
        Button {
          if !RepeatPress.isNow { pick(isComplete) }
        } label: {
          HStack(spacing: 6) {
            Text(isComplete ? "✓" : "×").accessibilityHidden(true)
            Text(isComplete ? Labels.markComplete : Labels.markIncomplete)
          }
        }
        .buttonStyle(MarkPress(isOn: isOn, fill: isComplete ? Look.score3 : Look.score1))
        .accessibilityAddTraits(isOn ? .isSelected : [])
      }
    }
    .disabled(block?.isLocked == true)
    .fixedSize()
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.mark)
  }
}

private struct MarkPress: ButtonStyle {
  let isOn: Bool
  let fill: Color
  @State private var isOver = false
  @Environment(\.isEnabled) private var isEnabled

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .font(.system(size: Look.textSm, weight: isOn ? .bold : .medium))
      .foregroundStyle(isOn ? Look.onMark : Look.text)
      .padding(.horizontal, Look.space3)
      .frame(height: 30)
      .background(isOn ? fill : isOver ? Look.controlFillHover : Look.controlFill, in: .capsule)
      .opacity(isEnabled ? configuration.isPressed ? 0.7 : 1 : 0.35)
      .contentShape(.capsule)
      .onHover { isOver = $0 }
  }
}
