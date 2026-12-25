import SwiftUI
import TeacherKit

/// The levels in one bar, the chosen one in its own colour with − and + beside its name. The columns never change width,
/// so picking a level moves nothing.
struct LevelPicker: View {
  let card: Rules.GraderCard
  let cell: Door.Cell
  let grader: Grader

  private static let signs: CGFloat = 64

  var body: some View {
    HStack(spacing: 2) {
      ForEach(card.levels, id: \.key) { level in
        Button {
          grader.pick(level.key, on: card.rowId, for: cell)
        } label: {
          segment(level)
        }
        .buttonStyle(OnLockedCard())
        .help(level.tip)
        .accessibilityLabel(level.spoken)
        .accessibilityAddTraits(level.isChosen ? .isSelected : [])
        .overlay(alignment: .trailing) {
          if level.isChosen, let signs = card.signs {
            SignButtons(signs: signs, level: level, rowId: card.rowId, cell: cell, grader: grader)
          }
        }
      }
    }
    .padding(2)
    .background(Look.segTrack, in: .rect(cornerRadius: 10))
    .accessibilityElement(children: .contain)
    .accessibilityLabel(card.barLabel)
  }

  /// The chosen level's name turns short by itself, where it doesn't fit beside − and +. The others turn short together,
  /// once one of theirs doesn't fit, and so do all of a rubric's own levels, which are numbered.
  private func segment(_ level: Rules.CardLevel) -> some View {
    let alike = card.levels.filter { $0.isChosen == level.isChosen || !level.number.isEmpty }
    let short = level.short.isEmpty ? level.number : level.short
    return ViewThatFits(in: .horizontal) {
      ZStack {
        ForEach(alike, id: \.key) { name(whole($0), $0).hidden() }
        name(whole(level), level)
      }
      if !short.isEmpty { name(short, level) }
    }
    .padding(.horizontal, Look.space1)
    .frame(maxWidth: .infinity, minHeight: 34)
    .background { if level.isChosen { RoundedRectangle(cornerRadius: Look.radiusSm).fill(Look.level(level.level)) } }
    // What it was, beside a recording sent again.
    .overlay {
      if card.was?.outlined == level.key {
        RoundedRectangle(cornerRadius: Look.radiusSm).strokeBorder(Look.text3, lineWidth: 2)
      }
    }
    .contentShape(.rect)
  }

  private func whole(_ level: Rules.CardLevel) -> String {
    [level.number, level.name].filter { !$0.isEmpty }.joined(separator: " ")
  }

  private func name(_ words: String, _ level: Rules.CardLevel) -> some View {
    Text(words)
      .font(.system(size: Look.textBase, weight: level.isChosen ? .bold : .medium))
      .foregroundStyle(level.isChosen ? Look.onMark : Look.text)
      .lineLimit(1)
      .padding(.trailing, level.isChosen && card.signs != nil ? Self.signs : 0)
  }
}

/// − and + on the chosen level.
struct SignButtons: View {
  let signs: Rules.CardSigns
  let level: Rules.CardLevel
  let rowId: Door.RowId
  let cell: Door.Cell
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
      grader.pick(sign: way, on: rowId, for: cell)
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
