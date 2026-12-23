import SwiftUI
import TeacherKit

/// One criterion or one competency: its name, its levels, and what each level says.
struct GraderCard: View {
  let card: Rules.GraderCard
  let grader: Grader
  let focus: FocusState<Grader.Focus?>.Binding

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      Text(card.name).font(.system(size: Look.textMd, weight: .semibold)).accessibilityAddTraits(.isHeader)
      LevelPicker(card: card, grader: grader)
      if grader.shown.levelWords != .never { words }
    }
    .padding(Look.space4)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(Look.surface, in: .rect(cornerRadius: Look.radiusLg))
    .overlay { RoundedRectangle(cornerRadius: Look.radiusLg).strokeBorder(Look.dividerMedium) }
    .shadow(color: .black.opacity(0.06), radius: 1, y: 1)
    .contentShape(.focusEffect, .rect(cornerRadius: Look.radiusLg))
    .focusable()
    .focused(focus, equals: .card(card.rowId))
    .id(card.rowId)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(card.name)
  }

  /// The chosen level's are darker, and no bolder: heavier words would wrap anew and move what is under them.
  private var words: some View {
    HStack(alignment: .top, spacing: 0) {
      ForEach(card.levels, id: \.key) { level in
        Text(level.words)
          .font(.system(size: Look.textSm))
          .foregroundStyle(level.isChosen ? Look.text : Look.text2)
          .fixedSize(horizontal: false, vertical: true)
          .frame(maxWidth: .infinity, alignment: .topLeading)
          .padding(.horizontal, Look.space3)
      }
    }
    .padding(.vertical, Look.space2)
    .background(Look.bg, in: .rect(cornerRadius: Look.radiusSm))
    // Each is said on its own level already.
    .accessibilityHidden(true)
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
    HStack(spacing: 2) {
      ForEach(card.levels, id: \.key) { level in
        Button {
          grader.pick(level, on: card)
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
    let isShort = !level.short.isEmpty && (names == .short || names == .chosenWhole && !level.isChosen)
    return Text(isShort ? level.short : [level.number, level.name].filter { !$0.isEmpty }.joined(separator: " "))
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
    Button {
      grader.pick(sign: way, on: card)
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
