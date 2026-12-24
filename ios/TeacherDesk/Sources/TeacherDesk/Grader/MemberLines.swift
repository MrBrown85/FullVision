import SwiftUI
import TeacherKit

private typealias Labels = Rules.GraderLabels

/// A table for the students of a group graded on a row on their own: the levels named once, then a line for each
/// (features/grader/web/MemberLines.tsx).
struct MemberLines: View {
  let own: Rules.RowOwn
  let rowId: Door.RowId
  let grader: Grader
  let focus: FocusState<Grader.Focus?>.Binding

  fileprivate static let who: CGFloat = 128
  fileprivate static let more: CGFloat = 32

  var body: some View {
    VStack(spacing: 2) {
      HStack(spacing: 2) {
        Color.clear.frame(width: Self.who, height: 1)
        ForEach(own.lines.first?.card.levels ?? [], id: \.key) { level in
          VStack(spacing: 0) {
            Text(level.number.isEmpty ? level.name : level.number)
            if !level.number.isEmpty { Text(level.name).font(.system(size: Look.textXs)) }
          }
          .lineLimit(1)
          .help(level.name)
          .frame(maxWidth: .infinity)
        }
        Color.clear.frame(width: Self.more, height: 1)
      }
      .font(.system(size: Look.textSm, weight: .medium))
      .foregroundStyle(Look.text2)
      .accessibilityHidden(true)
      ForEach(own.lines, id: \.studentId) { MemberLineRow(line: $0, rowId: rowId, grader: grader, focus: focus) }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(own.linesName)
  }
}

private struct MemberLineRow: View {
  let line: Rules.MemberLine
  let rowId: Door.RowId
  let grader: Grader
  let focus: FocusState<Grader.Focus?>.Binding

  private var cell: Door.Cell { grader.cell(of: line.studentId) }

  var body: some View {
    let stop = Grader.Focus.line(rowId, line.studentId)
    HStack(spacing: 2) {
      Button {
        grader.showWork(of: line.studentId)
        grader.focus = stop
      } label: {
        Text(line.name)
          .fontWeight(line.isShown ? .bold : .regular)
          .foregroundStyle(line.isShown ? Look.btnTintText : Look.text)
          .lineLimit(1)
          .frame(maxWidth: .infinity, minHeight: 30, alignment: .leading)
          .contentShape(.rect)
      }
      .buttonStyle(.plain)
      .frame(width: MemberLines.who)
      .help(line.name)
      .accessibilityLabel(line.spoken)
      .accessibilityAddTraits(line.isShown ? .isSelected : [])
      Group { ForEach(line.card.levels, id: \.key, content: level) }
        .disabled(line.isLocked)
        .opacity(line.isLocked ? Locks.pale : 1)
      Group {
        if line.back.isEmpty {
          Color.clear.frame(height: 1)
        } else {
          MoreMenu(name: line.name) {
            Button(line.back, systemImage: "arrow.uturn.backward") { grader.rejoin(line.studentId, on: rowId) }
          }
        }
      }
      .frame(width: MemberLines.more)
    }
    .font(.system(size: Look.textBase))
    .overlay {
      if focus.wrappedValue == stop {
        RoundedRectangle(cornerRadius: Look.radiusSm).strokeBorder(Look.active, lineWidth: 2)
      }
    }
    .background {
      Color.clear.focusable().focusEffectDisabled().focused(focus, equals: stop).accessibilityLabel(line.name)
    }
    .id(stop)
  }

  private func level(_ level: Rules.CardLevel) -> some View {
    Button {
      grader.pick(level.key, on: rowId, for: cell)
    } label: {
      RoundedRectangle(cornerRadius: Look.radiusSm)
        .fill(level.isChosen ? Look.level(level.level) : Look.segTrack)
        .frame(maxWidth: .infinity, minHeight: 30, maxHeight: 30)
        .overlay {
          if level.isChosen, line.card.signs == nil {
            Image(systemName: "checkmark").fontWeight(.bold).foregroundStyle(Look.onMark)
          }
        }
        .contentShape(.rect)
    }
    .buttonStyle(OnLockedCard())
    .help(level.tip)
    .accessibilityLabel("\(line.name), \(level.isChosen ? level.spoken : level.name)")
    .accessibilityAddTraits(level.isChosen ? .isSelected : [])
    .overlay {
      if level.isChosen, let signs = line.card.signs {
        SignButtons(signs: signs, level: level, rowId: rowId, cell: cell, grader: grader)
      }
    }
  }
}

/// What is under the lines: the students' own checklists, and their comments. On a row graded for each student, the
/// checklist is of whoever's pages show.
struct TheirOwn: View {
  let card: Rules.GraderCard
  let own: Rules.RowOwn
  let grader: Grader
  let focus: FocusState<Grader.Focus?>.Binding

  private var ticking: [Rules.MemberLine] {
    guard grader.isOpen(card) else { return [] }
    let shown = own.isEach ? [own.lines.first { $0.isShown } ?? own.lines.first].compactMap(\.self) : own.lines
    return shown.filter { $0.card.checklist != nil }
  }

  /// A competency's comments are always there. A criterion's are behind its Comment button, or show once written.
  private var talking: [Rules.MemberLine] {
    own.lines.filter { !card.isCommentClosed || grader.isCommenting(card) || (!own.isEach && $0.card.hasWords) }
  }

  var body: some View {
    ForEach(ticking, id: \.studentId) { line in
      For(words: line.checklistName)
      Checks(card: line.card, cell: grader.cell(of: line.studentId), grader: grader, focus: focus)
        .disabled(line.isLocked)
    }
    ForEach(talking, id: \.studentId) { line in
      VStack(alignment: .leading, spacing: Look.space1) {
        For(words: line.name)
        ForEach(line.card.comments, id: \.which) { comment in
          if !comment.label.isEmpty { Text(comment.label).font(.system(size: Look.textSm)).accessibilityHidden(true) }
          CommentBox(
            grader: grader, focus: focus, box: .row(card.rowId, comment.which, line.studentId),
            placeholder: comment.placeholder, spoken: comment.spoken)
        }
      }
      .disabled(line.isLocked)
    }
  }
}
