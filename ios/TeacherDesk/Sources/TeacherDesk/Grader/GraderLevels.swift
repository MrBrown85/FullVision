import SwiftUI
import TeacherKit

/// The levels in one bar, the chosen one in its own colour with − and + beside its name. The columns never change width,
/// so picking a level moves nothing.
struct LevelPicker: View {
  let card: Rules.GraderCard
  let cell: Door.Cell
  let grader: Grader
  /// How wide the bar is.
  let across: CGFloat

  /// What stands beside a name in its level: its edges, or − and + once it is chosen (web/useSize.ts).
  private static let edges: CGFloat = 8
  private static let signs: CGFloat = 61

  var body: some View {
    let short = shortened
    return HStack(spacing: 0) {
      ForEach(card.levels, id: \.key) { level in
        Button {
          grader.pick(level.key, on: card.rowId, for: cell)
        } label: {
          segment(level, isShort: short.contains(level.key))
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
  private var shortened: Set<Double> {
    let each = (across - 4) / CGFloat(max(card.levels.count, 1))
    func isTight(_ some: [Rules.CardLevel]) -> Bool {
      some.contains {
        let beside = $0.isChosen && card.signs != nil ? Self.signs : Self.edges
        return Ink.width(whole($0), Self.pen) + beside > each
      }
    }
    if card.levels.contains(where: { !$0.number.isEmpty }) {
      return isTight(card.levels) ? Set(card.levels.map(\.key)) : []
    }
    let (chosen, others) = (card.levels.filter(\.isChosen), card.levels.filter { !$0.isChosen })
    return Set((isTight(chosen) ? chosen : []).map(\.key) + (isTight(others) ? others : []).map(\.key))
  }

  private static let pen = Ink.Pen(size: Look.textBase, weight: .semibold)

  private func segment(_ level: Rules.CardLevel, isShort: Bool) -> some View {
    let short = level.short.isEmpty ? level.number : level.short
    return Text(isShort && !short.isEmpty ? short : whole(level))
      .font(.system(size: Look.textBase, weight: .semibold))
      // Only the colours change over time, as on the web. The words make room for − and + at once.
      .animation(Look.easeOut(Look.durationMicro)) { $0.foregroundStyle(level.isChosen ? Look.onMark : Look.text) }
      .lineLimit(1)
      .padding(.trailing, level.isChosen && card.signs != nil ? Self.signs - Look.space1 : 0)
      .padding(.horizontal, Look.space1)
      .frame(maxWidth: .infinity, minHeight: 36)
      .background {
        RoundedRectangle(cornerRadius: Look.radiusSm).fill(level.isChosen ? Look.level(level.level) : .clear)
          .shaded(level.isChosen ? Look.shadowSm : [])
          .animation(Look.easeOut(Look.durationMicro), value: level.isChosen)
      }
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
}

/// − and + on the chosen level.
struct SignButtons: View {
  let signs: Rules.CardSigns
  let level: Rules.CardLevel
  let rowId: Door.RowId
  let cell: Door.Cell
  let grader: Grader

  var body: some View {
    HStack(spacing: 0) {
      button(signs.minus, Rules.GraderLabels.lower, -1)
      button(signs.plus, Rules.GraderLabels.higher, 1)
    }
    .padding(.trailing, 1)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(signs.label)
  }

  private func button(_ sign: Rules.CardSign, _ mark: String, _ way: Int) -> some View {
    Button {
      grader.pick(sign: way, on: rowId, for: cell)
    } label: {
      Text(mark)
        .font(.system(size: Look.textXl, weight: .bold))
        .foregroundStyle(sign.isOn ? Look.level(level.level) : Look.onMark)
        .frame(width: 28, height: 28)
        .background { if sign.isOn { RoundedRectangle(cornerRadius: 6).fill(Look.onMark) } }
        .contentShape(.rect)
        .opacity(sign.isOff ? 0.45 : 1)
    }
    .buttonStyle(.bare)
    .disabled(sign.isOff)
    .help(sign.label)
    .accessibilityLabel(sign.label)
    .accessibilityAddTraits(sign.isOn ? .isSelected : [])
  }
}
