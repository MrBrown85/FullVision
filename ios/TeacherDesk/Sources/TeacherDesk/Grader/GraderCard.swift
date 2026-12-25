import SwiftUI
import TeacherKit

/// One criterion or one competency: its name, its levels, and what each level says or asks for.
struct GraderCard: View {
  let card: Rules.GraderCard
  let grader: Grader
  let focus: FocusState<Grader.Focus?>.Binding

  private var shown: Rules.GraderShown { grader.shown }
  /// Whose mark is on it: the grade that is open, or on a row it isn't read from, another's still with the group.
  private var cell: Door.Cell {
    card.own?.savesFor.map { grader.cell(of: $0) } ?? shown.cell
  }
  /// The row has levels of its own, and not only a line for each student.
  private var isGroups: Bool { card.own.map { $0.savesFor != nil } ?? true }

  var body: some View {
    Group {
      if isAcross {
        HStack(alignment: .top, spacing: Self.gap) {
          VStack(alignment: .leading, spacing: Look.space2) { asks }
            .frame(width: (inside - Self.gap) / 3, alignment: .leading)
          VStack(alignment: .leading, spacing: Look.space2) { answers }
        }
      } else {
        VStack(alignment: .leading, spacing: Look.space2) {
          asks
          answers
        }
      }
    }
    // The keyboard stays on it while it is locked, but 1 to 4 pick nothing.
    .modifier(OnCard(isIn: focus.wrappedValue == .card(card.rowId) && !shown.isLocked))
    .opacity(shown.isLocked ? Locks.pale : 1)
    // Beside what is on the card and not around it, or its first box draws itself as having the keyboard too.
    .background {
      Color.clear.focusable().focusEffectDisabled().focused(focus, equals: .card(card.rowId))
        .accessibilityLabel(card.name)
    }
    .id(card.rowId)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(card.name)
  }

  private static let gap = Look.space5
  private var inside: CGFloat { grader.width - 2 * Look.space4 }
  /// A competency, or a single-point rubric's standard: what it asks at the left and its levels at the right, where both
  /// have room (features/grader/web/Cards.tsx, `Competency`).
  private var isAcross: Bool {
    (shown.kind == .singlePoint || shown.kind == .competencies) && inside >= 280 + 480 + Self.gap
  }

  @ViewBuilder private var asks: some View {
    heading
    if !card.words.isEmpty {
      if shown.kind == .singlePoint {
        Text(Rules.GraderLabels.standard).font(.system(size: Look.textSm, weight: .semibold))
      }
      Text(card.words).font(.system(size: Look.textBase)).foregroundStyle(Look.text2)
        .fixedSize(horizontal: false, vertical: true)
    }
  }

  @ViewBuilder private var answers: some View {
    if let own = card.own {
      ForEach([own.label, own.allApart].filter { !$0.isEmpty }, id: \.self) { For(words: $0) }
    }
    if isGroups {
      LevelPicker(card: card, cell: cell, grader: grader)
        .keptClear(grader.pressed.flatMap { $0.cell == cell && $0.row == card.rowId ? $0 : nil })
        .disabled(shown.isLocked)
    }
    if let own = card.own, !own.lines.isEmpty {
      MemberLines(own: own, rowId: card.rowId, grader: grader, focus: focus)
    }
    if let was = card.was { Was(was: was) }
    Group {
      if grader.hasLevelWords, isGroups { words }
      if isGroups, card.checklist != nil, grader.isOpen(card) {
        Checks(card: card, cell: cell, grader: grader, focus: focus)
      }
      if isGroups { RowComments(card: card, grader: grader, focus: focus) }
    }
    .disabled(shown.isLocked)
    if let own = card.own { TheirOwn(card: card, own: own, grader: grader, focus: focus) }
  }

  private var heading: some View {
    HStack(spacing: Look.space2) {
      Text(card.name).font(.system(size: Look.textMd, weight: .semibold)).accessibilityAddTraits(.isHeader)
      ForEach(card.codes, id: \.self) { Chip(words: $0) }
      Spacer(minLength: 0)
      MomentChip(listening: grader.work.listening, rowId: card.rowId)
      if card.isNotScored {
        Text(Rules.GraderLabels.notScored).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
      }
      if let checklist = card.checklist {
        Folds(
          icon: "checkmark.square", words: checklist.text, name: checklist.spoken, isOpen: grader.isOpen(card)
        ) { grader.fold(card) }
        .help(Rules.GraderLabels.checklist)
      }
      if card.isCommentClosed, let comment = card.comments.first {
        Folds(
          icon: "text.bubble", words: comment.label, name: comment.spoken, isOpen: grader.isCommenting(card),
          isMarked: hasComment
        ) { grader.comment(on: card) }
        .disabled(shown.isLocked)
      }
      if let offers = card.own?.offers, !offers.isEmpty {
        MoreMenu(name: card.name) {
          ForEach(offers, id: \.studentId) { offer in
            Button(offer.label) { grader.separate(offer.studentId, on: card.rowId) }
          }
        }
      }
    }
    .frame(minHeight: 24)
  }

  /// The chosen level's are darker, and no bolder: heavier words would wrap anew and move what is under them.
  private var words: some View {
    UnderLevels(levels: card.levels) { level in
      Text(level.words)
        .font(.system(size: Look.textSm))
        .foregroundStyle(level.isChosen ? Look.text : Look.text2)
        .fixedSize(horizontal: false, vertical: true)
    }
    .padding(.vertical, Look.space2)
    .background(Look.bg, in: .rect(cornerRadius: Look.radiusSm))
    // Each is said on its own level already.
    .accessibilityHidden(true)
  }

  private var hasComment: Bool {
    if isGroups { return !grader.text(in: .row(card.rowId, .comment)).isEmpty }
    return card.own?.lines.contains { $0.card.hasWords } == true
  }
}

extension Rules.GraderCard {
  var hasWords: Bool { comments.contains { !$0.text.isEmpty } }
}

/// Whose what is under it is.
struct For: View {
  let words: String

  var body: some View {
    Text(words).font(.system(size: Look.textSm, weight: .semibold)).foregroundStyle(Look.text2)
  }
}

/// What it was on the first try.
private struct Was: View {
  let was: Rules.CardWas

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(was.words)
      if was.isToPick { Text(Rules.GraderLabels.pickNew).foregroundStyle(Look.noticeText) }
    }
    .font(.system(size: Look.textSm))
    .foregroundStyle(Look.text2)
  }
}

/// Something under each level of the bar, as wide as it.
private struct UnderLevels<Under: View>: View {
  let levels: [Rules.CardLevel]
  @ViewBuilder let under: (Rules.CardLevel) -> Under

  var body: some View {
    HStack(alignment: .top, spacing: 2) {
      ForEach(levels, id: \.key) { level in
        under(level).padding(.horizontal, Look.space2).frame(maxWidth: .infinity, alignment: .topLeading)
      }
    }
    .padding(.horizontal, 2)
  }
}

/// The boxes to tick, under the level each is for. On a narrow rubric they are rows, and a level with none is left out.
struct Checks: View {
  let card: Rules.GraderCard
  let cell: Door.Cell
  let grader: Grader
  let focus: FocusState<Grader.Focus?>.Binding

  var body: some View {
    Group {
      if grader.width < grader.shown.checklistWidth {
        VStack(alignment: .leading, spacing: Look.space3) {
          ForEach(card.levels.filter { !$0.checks.isEmpty }, id: \.key) { level in
            VStack(alignment: .leading, spacing: Look.space1) {
              Text(level.name).fontWeight(.semibold)
              boxes(level)
            }
          }
        }
      } else {
        UnderLevels(levels: card.levels, under: boxes)
      }
    }
    .font(.system(size: Look.textSm))
    .padding(.top, Look.space1)
  }

  private func boxes(_ level: Rules.CardLevel) -> some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      ForEach(level.checks) { check in
        Toggle(
          check.words,
          isOn: Binding {
            check.isTicked
          } set: { [cell] _ in
            grader.tick(check, on: card.rowId, for: cell)
          }
        )
        .toggleStyle(.houseTick)
        .focused(focus, equals: .check(check.id))
      }
    }
    .tint(Look.level(level.level))
  }
}

/// A small button in a card's heading that opens something under it. In colour when it is open or has something in it.
private struct Folds: View {
  let icon: String
  let words: String
  let name: String
  let isOpen: Bool
  var isMarked = false
  let press: () -> Void

  var body: some View {
    let isLit = isOpen || isMarked
    HStack(spacing: Look.space1) {
      Image(systemName: icon).symbolVariant(isMarked ? .fill : .none)
      Text(words)
    }
    .font(.system(size: Look.textSm, weight: .semibold))
    .foregroundStyle(isLit ? Look.btnTintText : Look.text)
    .padding(.horizontal, Look.space2)
    .frame(minHeight: 24)
    .background(isLit ? Look.btnTint : Look.controlFill, in: .rect(cornerRadius: Look.radiusSm))
    .accessibilityHidden(true)
    .overlay { FoldButton(name: name, isOpen: isOpen, press: press) }
  }
}
