import SwiftUI
import TeacherKit

private typealias Labels = Rules.AssignmentsLabels

/// One line of a row: whose or what it is, its levels in one bar, and under them its checklist and comment
/// (web/grading/LineRow.tsx). 1 to 4 give a level and go down, + and − fine-tune it, 0 and Delete clear it, K opens the
/// checklist and C the comment, and the arrows go up and down.
struct LinePart: View {
  let row: Rules.CardRow
  let line: Rules.CardLine
  let open: Rules.OpenCard
  let id: Door.AssessmentId
  let model: AssignmentsModel
  let at: FocusState<CardFocus?>.Binding
  let keys: CardKeyboard
  @Environment(\.isNarrowPage) private var isNarrow
  /// The checklist is not as the teacher has them by default.
  @State private var isFlipped = false
  @State private var isNoting = false

  private var cell: Door.Cell { model.cell(id, line.studentId) }
  private var focus: CardFocus { .row(line.studentId, row.rowId) }
  private var isListOpen: Bool { !line.checklist.isEmpty && open.checklistsOpen != isFlipped }

  var body: some View {
    let row =
      isNarrow
      ? AnyLayout(VStackLayout(alignment: .leading, spacing: Look.space1))
      : AnyLayout(HStackLayout(alignment: .top, spacing: Look.space3))
    row {
      side.frame(width: isNarrow ? nil : 190, alignment: .leading)
      VStack(alignment: .leading, spacing: Look.space1) {
        levels
        if line.showsWords { columns { Text($0.words).foregroundStyle($0.isChosen ? Look.text : Look.text2) } }
        if isListOpen { columns(checks) }
        ForEach(line.comments, id: \.which) { comment in
          if line.isSinglePoint || isNoting { box(comment) } else if !comment.text.isEmpty { note(comment) }
        }
        ForEach(line.alone, id: \.studentId) { Text("\(Text($0.first).bold()) \($0.text)") }
      }
      .font(.system(size: Look.textSm))
    }
    .padding(.vertical, 2)
    .contentShape(.focusEffect, .rect(cornerRadius: Look.radiusSm))
    .background {
      Color.clear.contentShape(.rect).focusable().modifier(TakesKeyboard(place: focus, at: at, keys: keys))
        .onKeyPress(phases: .down) { keyed($0) }
        .accessibilityLabel(line.spoken)
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(line.spoken)
  }

  private var side: some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(line.who.isEmpty ? row.name : line.who)
        .font(.system(size: Look.textBase, weight: .medium))
        .lineLimit(2)
        .help(row.words.isEmpty ? row.name : row.words)
      HStack(spacing: Look.space2) {
        if !line.checklist.isEmpty {
          tool(line.checklist, "Checklist (K)", "\(Labels.checklist), \(line.spoken)", isOn: isListOpen) {
            isFlipped.toggle()
          }
        }
        if !line.isSinglePoint, let comment = line.comments.first {
          tool(Labels.comment, "Comment (C)", comment.spoken, isOn: isNoting || !comment.text.isEmpty) { note() }
        }
      }
      if isListOpen, let advice = line.advice {
        Text(advice.words).fontWeight(.semibold).foregroundStyle(Look.level(advice.level))
        if !advice.hint.isEmpty { Text(advice.hint).foregroundStyle(Look.text2) }
      }
    }
    .font(.system(size: Look.textXs))
  }

  private func tool(_ name: String, _ tip: String, _ spoken: String, isOn: Bool, press: @escaping () -> Void)
    -> some View
  {
    Button(name, action: press)
      .buttonStyle(.plain)
      .foregroundStyle(isOn ? Look.link : Look.text2)
      .help(tip)
      .accessibilityLabel(spoken)
  }

  private var levels: some View {
    HStack(spacing: 2) {
      ForEach(line.levels, id: \.key) { level in
        HStack(spacing: 2) {
          Button {
            if !RepeatPress.isNow { model.pick(level.key, on: row.rowId, for: cell) }
          } label: {
            Text(level.number.isEmpty ? level.name : "\(level.number) \(level.name)")
              .font(.system(size: Look.textSm, weight: level.isChosen ? .bold : .medium))
              .foregroundStyle(level.isChosen ? Look.onMark : Look.text)
              .lineLimit(1)
              .minimumScaleFactor(0.8)
              .frame(maxWidth: .infinity, minHeight: 26)
              .contentShape(.rect)
          }
          .buttonStyle(.plain)
          .accessibilityAddTraits(level.isChosen ? .isSelected : [])
          if level.isChosen { ForEach(line.signs, id: \.sign) { sign($0, level) } }
        }
        .background { if level.isChosen { fill(level) } }
        .help(level.tip)
      }
    }
    .padding(2)
    .background(Look.segTrack, in: .rect(cornerRadius: Look.radiusSm))
    .disabled(line.isLocked)
    .opacity(line.isLocked ? 0.5 : 1)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(line.spoken)
  }

  /// Its criteria disagree: the level is the lowest, and fainter.
  private func fill(_ level: Rules.WorkLevel) -> some View {
    RoundedRectangle(cornerRadius: Look.radiusXs).fill(Look.level(level.level)).opacity(line.isMixed ? 0.6 : 1)
  }

  private func sign(_ sign: Rules.WorkSign, _ level: Rules.WorkLevel) -> some View {
    Button {
      // The second press of a double click on a level can land here, where − and + have come up.
      if !RepeatPress.isNow { model.pick(sign: Int(sign.sign), on: row.rowId, for: cell) }
    } label: {
      Text(sign.mark)
        .font(.system(size: Look.textBase, weight: .bold))
        .foregroundStyle(sign.isOn ? Look.level(level.level) : Look.onMark)
        .frame(width: 20, height: 20)
        .background { if sign.isOn { RoundedRectangle(cornerRadius: 5).fill(Look.onMark) } }
        .contentShape(.rect)
        .opacity(sign.isOff ? 0.4 : 1)
    }
    .buttonStyle(.plain)
    .disabled(sign.isOff)
    .help(sign.label)
    .accessibilityLabel(sign.label)
    .accessibilityAddTraits(sign.isOn ? .isSelected : [])
    .padding(.trailing, 2)
  }

  /// Something under each level of the bar, as wide as it.
  private func columns(@ViewBuilder _ under: @escaping (Rules.WorkLevel) -> some View) -> some View {
    HStack(alignment: .top, spacing: 2) {
      ForEach(line.levels, id: \.key) { level in
        under(level)
          .fixedSize(horizontal: false, vertical: true)
          .padding(.horizontal, Look.space1)
          .frame(maxWidth: .infinity, alignment: .topLeading)
      }
    }
  }

  private func checks(_ level: Rules.WorkLevel) -> some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      ForEach(level.checks) { check in
        Toggle(
          check.words,
          isOn: Binding {
            check.isTicked
          } set: {
            model.tick(check.id, $0, on: row.rowId, for: cell)
          }
        )
        .toggleStyle(.checkbox)
        .disabled(line.isLocked)
      }
    }
  }

  // MARK: Its comment

  private func note() {
    isNoting.toggle()
    guard isNoting, let comment = line.comments.first else { return }
    Task { at.wrappedValue = .box(boxOf(comment)) }  // once its box is there
  }

  private func note(_ comment: Rules.WorkComment) -> some View {
    Button(comment.text) { note() }
      .buttonStyle(.plain)
      .foregroundStyle(Look.text2)
      .multilineTextAlignment(.leading)
      .fixedSize(horizontal: false, vertical: true)
  }

  private func boxOf(_ comment: Rules.WorkComment) -> CardBox {
    CardBox(cell: cell, what: .row(row.rowId, comment.which))
  }

  private func box(_ comment: Rules.WorkComment) -> some View {
    let box = boxOf(comment)
    return HStack(alignment: .firstTextBaseline, spacing: Look.space2) {
      if line.isSinglePoint { Text(comment.label).fontWeight(.semibold).frame(width: 90, alignment: .leading) }
      TextField(
        comment.spoken,
        text: Binding {
          model.boxes.text(in: box, saved: comment.text)
        } set: {
          model.boxes.type($0, in: box, saved: comment.text)
        }, prompt: Text(comment.placeholder), axis: .vertical
      )
      .lineLimit(1...6)
      .textFieldStyle(.roundedBorder)
      .modifier(TakesKeyboard(place: .box(box), at: at, keys: keys))
      // Return goes to the next row, and from the last to the Overall Comment.
      .onSubmit {
        guard !line.isSinglePoint else { return at.wrappedValue = nil }
        isNoting = false
        let block = open.blocks.first { $0.rows.contains { rows in lines(rows).contains(focus) } }
        let own = block?.rows.flatMap(lines) ?? []
        if own.last == focus, let block {
          at.wrappedValue = .box(CardBox(cell: model.cell(id, block.studentId), what: .comment))
        } else {
          step(1)
        }
      }
      .onExitCommand { at.wrappedValue = focus }
    }
  }

  // MARK: Its keys

  private func keyed(_ press: KeyPress) -> KeyPress.Result {
    if let next = keys.next, next != focus, let row = row(at: next) { return row.keyed(press) }
    guard press.modifiers.isDisjoint(with: [.command, .control, .option]) else { return .ignored }
    let key = press.characters.lowercased()
    switch press.key {
    case .downArrow: return step(1)
    case .upArrow: return step(-1)
    case .delete, .deleteForward: return clear()
    default: break
    }
    if key == "c", !line.comments.isEmpty, !line.isSinglePoint {
      note()
    } else if key == "k", !line.checklist.isEmpty {
      isFlipped.toggle()
    } else if line.isLocked {
      return .ignored
    } else if let level = line.levels.first(where: { String(Int($0.key)) == key }) {
      if !level.isChosen { model.pick(level.key, on: row.rowId, for: cell) }
      return step(1)
    } else if key == "+" || key == "=" {
      model.pick(sign: 1, on: row.rowId, for: cell)
    } else if key == "-" || key == "_" {
      model.pick(sign: -1, on: row.rowId, for: cell)
    } else {
      return key == "0" || key == "\u{7F}" ? clear() : .ignored
    }
    return .handled
  }

  /// The row the keyboard is on its way to.
  private func row(at place: CardFocus) -> LinePart? {
    for row in open.blocks.flatMap(\.rows) {
      for line in [row.line].compactMap({ $0 }) + row.own where .row(line.studentId, row.rowId) == place {
        return LinePart(row: row, line: line, open: open, id: id, model: model, at: at, keys: keys)
      }
    }
    return nil
  }

  private func clear() -> KeyPress.Result {
    guard !line.isLocked else { return .ignored }
    model.clear(row.rowId, for: cell)
    return .handled
  }

  /// The lines of a row that can be graded, and this one.
  private func lines(_ row: Rules.CardRow) -> [CardFocus] {
    ([row.line].compactMap { $0 } + row.own)
      .filter { !$0.isLocked || ($0.studentId == line.studentId && row.rowId == self.row.rowId) }
      .map { CardFocus.row($0.studentId, row.rowId) }
  }

  /// To the next open row of the card, or the one before.
  @discardableResult
  private func step(_ by: Int) -> KeyPress.Result {
    let rows = open.blocks.flatMap { block in block.rows.flatMap(lines).map { (block.studentId, $0) } }
    guard let now = rows.firstIndex(where: { $0.1 == focus }), rows.indices.contains(now + by) else { return .handled }
    keys.go(to: rows[now + by].1, of: rows[now + by].0, at, model)
    return .handled
  }
}
