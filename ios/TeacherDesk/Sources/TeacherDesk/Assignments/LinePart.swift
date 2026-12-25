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
  @Environment(\.cardRoom) private var room
  /// The checklist is not as the teacher has them by default.
  @State private var isFlipped = false
  @State private var isNoting = false

  private var cell: Door.Cell { model.cell(id, line.studentId) }
  /// As it is at a press: this row is drawn again only when it changes itself.
  private var now: Rules.OpenCard { model.grading[id] ?? open }
  private var focus: CardFocus { .row(line.studentId, row.rowId) }
  private var isListOpen: Bool { !line.checklist.isEmpty && open.checklistsOpen != isFlipped }

  var body: some View {
    let row =
      room.isNarrowRow
      ? AnyLayout(VStackLayout(alignment: .leading, spacing: Look.space1))
      : AnyLayout(HStackLayout(alignment: .top, spacing: Look.space3))
    row {
      side.frame(width: room.isNarrowRow ? nil : CardRoom.side, alignment: .leading)
      VStack(alignment: .leading, spacing: Look.space2) {
        CardLevels(line: line) {
          model.pick($0, on: self.row.rowId, for: cell)
        } sign: {
          model.pick(sign: $0, on: self.row.rowId, for: cell)
        }
        if line.showsWords { columns { Text($0.words) } }
        if isListOpen { columns(checks) }
        ForEach(line.comments, id: \.which) { comment in
          if line.isSinglePoint || isNoting { box(comment) } else if !comment.text.isEmpty { note(comment) }
        }
        ForEach(line.alone, id: \.studentId) {
          Text("\(Text($0.first).bold().foregroundStyle(Look.text)) \($0.text)").foregroundStyle(Look.text2)
            .padding(.leading, Look.space5)
        }
      }
      .font(.system(size: Look.textSm))
    }
    .contentShape(.focusEffect, .rect(cornerRadius: 9))
    .background {
      Color.clear.contentShape(.rect).focusable().focused(at, equals: focus)
        .onKeyPress(phases: .down) { keyed($0) }
        .accessibilityLabel(line.spoken)
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(line.spoken)
  }

  private var side: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      Text(line.who.isEmpty ? row.name : line.who)
        .font(.system(size: Look.textSm, weight: .bold))
        .fixedSize(horizontal: false, vertical: true)
        .help(row.words.isEmpty ? row.name : row.words)
      if !line.checklist.isEmpty || (!line.isSinglePoint && !line.comments.isEmpty) {
        HStack(spacing: Look.space2) {
          if !line.checklist.isEmpty {
            tool(line.checklist, "Checklist (K)", "\(Labels.checklist), \(line.spoken)", isOn: isListOpen) {
              isFlipped.toggle()
            }
          }
          if !line.isSinglePoint, let comment = line.comments.first {
            let isOn = isNoting || !comment.text.isEmpty || !line.alone.isEmpty
            tool(Labels.comment, "Comment (C)", comment.spoken, isOn: isOn) { note() }
          }
        }
      }
      if isListOpen, let advice = line.advice {
        Text("\(Text(advice.words).bold().foregroundStyle(Look.markWords(advice.level))) \(advice.hint)")
          .font(.system(size: Look.textXs))
          .lineSpacing(2)
          .foregroundStyle(Look.text2)
          .fixedSize(horizontal: false, vertical: true)
      }
    }
    .padding(.top, room.isNarrowRow ? 0 : Look.space2)
  }

  private func tool(_ name: String, _ tip: String, _ spoken: String, isOn: Bool, press: @escaping () -> Void)
    -> some View
  {
    Button(name, action: press)
      .buttonStyle(SmallPill(isOn: isOn))
      .help(tip)
      .accessibilityLabel(spoken)
  }

  /// Something under each level of the bar, as wide as it, or one under another where a word has no room.
  @ViewBuilder private func columns(@ViewBuilder _ under: @escaping (Rules.WorkLevel) -> some View) -> some View {
    if room.isStacked {
      VStack(spacing: 2) {
        ForEach(line.levels, id: \.key) { level in
          VStack(alignment: .leading, spacing: 0) {
            Text(level.name).bold().foregroundStyle(Look.markWords(level.level))
            under(level).fixedSize(horizontal: false, vertical: true)
          }
          .modifier(LevelColumn(level: level))
        }
      }
    } else {
      HStack(alignment: .top, spacing: 2) {
        ForEach(line.levels, id: \.key) { level in
          under(level).fixedSize(horizontal: false, vertical: true)
            .frame(maxHeight: .infinity, alignment: .top)
            .modifier(LevelColumn(level: level))
        }
      }
      .fixedSize(horizontal: false, vertical: true)
    }
  }

  private func checks(_ level: Rules.WorkLevel) -> some View {
    VStack(alignment: .leading, spacing: 9) {
      ForEach(level.checks) { check in
        Toggle(
          check.words,
          isOn: Binding {
            check.isTicked
          } set: {
            model.tick(check.id, $0, on: row.rowId, for: cell)
          }
        )
        .toggleStyle(.houseTick).controlSize(.small)
        .environment(\.tickInk, Look.mark(level.level))
        .disabled(line.isLocked)
      }
    }
    .padding(.vertical, 5)
  }

  // MARK: Its comment

  private func note() {
    isNoting.toggle()
    guard isNoting, let comment = line.comments.first else { return }
    Task { at.wrappedValue = .box(boxOf(comment)) }  // once its box is there
  }

  private func note(_ comment: Rules.WorkComment) -> some View {
    Button(comment.text) { note() }
      .buttonStyle(.bare)
      .multilineTextAlignment(.leading)
      .fixedSize(horizontal: false, vertical: true)
      .padding(.horizontal, Look.space2)
      .padding(.vertical, Look.space1)
      .background(Look.btnTint, in: .rect(cornerRadius: 7))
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
      .textFieldStyle(.house)
      .focused(at, equals: .box(box))
      // Return goes to the next row, and from the last to the Overall Comment.
      .onSubmit {
        guard !line.isSinglePoint else { return at.wrappedValue = nil }
        isNoting = false
        let block = now.blocks.first { $0.rows.contains { rows in lines(rows).contains(focus) } }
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
    let rows = now.blocks.flatMap { $0.rows.flatMap(lines) }
    guard let now = rows.firstIndex(of: focus), rows.indices.contains(now + by) else { return .handled }
    at.wrappedValue = rows[now + by]
    return .handled
  }
}

/// What stands under one level, edged and tinted its colour when it is the one given.
private struct LevelColumn: ViewModifier {
  let level: Rules.WorkLevel

  func body(content: Content) -> some View {
    let shape = RoundedRectangle(cornerRadius: 7)
    content
      .font(.system(size: Look.textXs))
      .lineSpacing(2)
      .foregroundStyle(level.isChosen ? Look.text : Look.text2)
      .frame(maxWidth: .infinity, alignment: .topLeading)
      .padding(Look.space2)
      .background(level.isChosen ? Look.markSoft(level.level) : .clear, in: shape)
      .overlay { shape.strokeBorder(level.isChosen ? Look.mark(level.level) : Look.dividerSubtle) }
  }
}

/// A small grey button, blue while what it opens is there.
struct SmallPill: ButtonStyle {
  var isOn = false
  var height: CGFloat = 24
  var round: CGFloat = 7
  @State private var isOver = false

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .font(.system(size: Look.textXs, weight: .semibold))
      .foregroundStyle(isOn ? Look.btnTintText : Look.text)
      .padding(.horizontal, height > 24 ? Look.space3 : Look.space2)
      .frame(height: height)
      .background(
        isOn ? Look.btnTint : isOver ? Look.controlFillHover : Look.controlFill, in: .rect(cornerRadius: round)
      )
      .opacity(configuration.isPressed ? 0.7 : 1)
      .contentShape(.rect)
      .onHover { isOver = $0 }
  }
}

/// A level given on one line draws only that line again.
extension LinePart: @MainActor Equatable {
  static func == (was: LinePart, now: LinePart) -> Bool {
    was.line == now.line && was.row == now.row && was.id == now.id && was.model === now.model
      && was.open.checklistsOpen == now.open.checklistsOpen
  }
}
