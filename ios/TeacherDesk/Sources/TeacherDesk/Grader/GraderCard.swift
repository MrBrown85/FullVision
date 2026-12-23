import SwiftUI
import TeacherKit

/// One criterion or one competency: its name, its levels, and what each level says or asks for.
struct GraderCard: View {
  let card: Rules.GraderCard
  let grader: Grader
  let focus: FocusState<Grader.Focus?>.Binding

  private var shown: Rules.GraderShown { grader.shown }

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      heading
      if !card.words.isEmpty {
        if shown.kind == .singlePoint {
          Text(Rules.GraderLabels.standard).font(.system(size: Look.textSm, weight: .semibold))
        }
        Text(card.words).font(.system(size: Look.textBase)).foregroundStyle(Look.text2)
      }
      Group {
        LevelPicker(card: card, grader: grader)
        if shown.levelWords != .never { words }
        if card.checklist != nil, grader.isOpen(card) { checks }
      }
      .modifier(Locks(isLocked: shown.isLocked))
    }
    .modifier(OnCard(isIn: focus.wrappedValue == .card(card.rowId)))
    // Beside what is on the card and not around it, or its first box draws itself as having the keyboard too.
    .background {
      Color.clear.focusable().focusEffectDisabled().focused(focus, equals: .card(card.rowId))
        .accessibilityElement().accessibilityLabel(card.name)
    }
    .id(card.rowId)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(card.name)
  }

  private var heading: some View {
    HStack(spacing: Look.space2) {
      Text(card.name).font(.system(size: Look.textMd, weight: .semibold)).accessibilityAddTraits(.isHeader)
      ForEach(card.codes, id: \.self) { Chip(words: $0) }
      if let checklist = card.checklist {
        Button {
          grader.fold(card)
        } label: {
          HStack(spacing: Look.space1) {
            Image(systemName: "checkmark.square")
            Text(checklist.text)
            Image(systemName: "chevron.down").imageScale(.small).rotationEffect(.degrees(grader.isOpen(card) ? 0 : -90))
          }
          .font(.system(size: Look.textSm, weight: .medium))
          .foregroundStyle(Look.text2)
          .padding(.horizontal, Look.space2)
          .frame(minHeight: 24)
          .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .help(Rules.GraderLabels.checklist)
        // Said as open or closed, in the Mac's own words.
        .accessibilityRepresentation {
          DisclosureGroup(
            isExpanded: Binding {
              grader.isOpen(card)
            } set: { _ in
              grader.fold(card)
            }
          ) {
          } label: {
            Text(checklist.spoken)
          }
        }
      }
      Spacer(minLength: 0)
      if card.isNotScored {
        Text(Rules.GraderLabels.notScored).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
      }
    }
    .frame(minHeight: 24)
  }

  /// The chosen level's are darker, and no bolder: heavier words would wrap anew and move what is under them.
  private var words: some View {
    columns { level in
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

  private var checks: some View {
    columns { level in
      VStack(alignment: .leading, spacing: Look.space2) {
        ForEach(level.checks) { check in
          Toggle(
            check.words,
            isOn: Binding {
              check.isTicked
            } set: { [cell = shown.cell] _ in
              grader.tick(check, on: card.rowId, for: cell)
            }
          )
          .toggleStyle(.checkbox)
          .focused(focus, equals: .check(check.id))
        }
      }
      .font(.system(size: Look.textSm))
      .tint(Look.level(level.level))
    }
    .padding(.top, Look.space1)
  }

  /// Something under each level of the bar, as wide as it.
  private func columns(@ViewBuilder _ under: @escaping (Rules.CardLevel) -> some View) -> some View {
    HStack(alignment: .top, spacing: 2) {
      ForEach(card.levels, id: \.key) { level in
        under(level).padding(.horizontal, Look.space2).frame(maxWidth: .infinity, alignment: .topLeading)
      }
    }
    .padding(.horizontal, 2)
  }
}

/// The levels in one bar, the chosen one in its own colour with − and + beside its name. The columns never change width,
/// so picking a level moves nothing.
private struct LevelPicker: View {
  let card: Rules.GraderCard
  let grader: Grader

  /// How much of a name there is room for: every level turns to its short name together, the chosen one last.
  private enum Names: CaseIterable { case whole, chosenWhole, short }
  private static let signs: CGFloat = 64

  var body: some View {
    ViewThatFits(in: .horizontal) {
      ForEach(Names.allCases, id: \.self) { bar($0) }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(card.barLabel)
  }

  private func bar(_ names: Names) -> some View {
    let cell = grader.shown.cell
    return HStack(spacing: 2) {
      ForEach(card.levels, id: \.key) { level in
        Button {
          grader.pick(level.key, on: card.rowId, for: cell)
        } label: {
          segment(level, names)
        }
        .buttonStyle(.plain)
        .help(level.tip)
        .accessibilityLabel(level.spoken)
        .accessibilityAddTraits(level.isChosen ? .isSelected : [])
        .overlay(alignment: .trailing) {
          if level.isChosen, let signs = card.signs {
            SignButtons(signs: signs, level: level, card: card, grader: grader)
          }
        }
      }
    }
    .padding(2)
    .background(Look.segTrack, in: .rect(cornerRadius: 10))
  }

  private func segment(_ level: Rules.CardLevel, _ names: Names) -> some View {
    ZStack {
      // Every column is as wide as the widest name needs, so they are all alike and the names either all fit or don't.
      ForEach(card.levels, id: \.key) { each in
        name(each, names).hidden()
      }
      name(level, names).foregroundStyle(level.isChosen ? Look.onMark : Look.text)
    }
    .padding(.horizontal, Look.space2)
    .frame(maxWidth: .infinity, minHeight: 34)
    .background { if level.isChosen { RoundedRectangle(cornerRadius: Look.radiusSm).fill(Look.level(level.level)) } }
    .contentShape(.rect)
  }

  private func name(_ level: Rules.CardLevel, _ names: Names) -> some View {
    // A rubric's own level has its number for a short name.
    let short = level.short.isEmpty ? level.number : level.short
    let isShort = !short.isEmpty && (names == .short || names == .chosenWhole && !level.isChosen)
    return Text(isShort ? short : [level.number, level.name].filter { !$0.isEmpty }.joined(separator: " "))
      .font(.system(size: Look.textBase, weight: level.isChosen ? .bold : .medium))
      .lineLimit(1)
      .padding(.trailing, level.isChosen && card.signs != nil ? Self.signs : 0)
  }
}

/// − and + on the chosen level.
private struct SignButtons: View {
  let signs: Rules.CardSigns
  let level: Rules.CardLevel
  let card: Rules.GraderCard
  let grader: Grader

  var body: some View {
    HStack(spacing: 2) {
      button(signs.minus, Rules.GraderLabels.lower, -1)
      button(signs.plus, Rules.GraderLabels.higher, 1)
    }
    .padding(.trailing, Look.space1)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(signs.label)
  }

  private func button(_ sign: Rules.CardSign, _ mark: String, _ way: Int) -> some View {
    let cell = grader.shown.cell
    return Button {
      grader.pick(sign: way, on: card.rowId, for: cell)
    } label: {
      Text(mark)
        .font(.system(size: Look.textLg, weight: .bold))
        .foregroundStyle(sign.isOn ? Look.level(level.level) : Look.onMark)
        .frame(width: 26, height: 26)
        .background { if sign.isOn { RoundedRectangle(cornerRadius: 6).fill(Look.onMark) } }
        .contentShape(.rect)
        .opacity(sign.isOff ? 0.4 : 1)
    }
    .buttonStyle(.plain)
    .disabled(sign.isOff)
    .help(sign.label)
    .accessibilityLabel(sign.label)
    .accessibilityAddTraits(sign.isOn ? .isSelected : [])
  }
}
