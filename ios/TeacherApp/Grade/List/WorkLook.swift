import FullVisionKit
import SwiftUI
import TeacherKit

/// What a piece is, in a word or two: its category, its rubric or how it is scored, and whether it is done together.
/// Drawn as the Mac's Assignments page draws it (TeacherDesk, ChipPart).
struct WorkChip: View {
  let chip: Rules.PhoneChip

  private struct Style {
    var words = Color.ink
    var fill = Color.clear
    var edge = Color.clear
    var icon: String?
  }

  private var style: Style {
    switch chip.look {
    case "category": Style(words: .ink2, fill: .page)
    case "needs": Style(words: LevelLook(2).text, fill: LevelLook(2).tint)
    case "rubric": Style(edge: .hairline, icon: "tablecells")
    case "blue": Style(words: .actionOnTint, fill: .said)
    default: Style(edge: .hairline)
    }
  }

  var body: some View {
    let (style, shape) = (style, RoundedRectangle(cornerRadius: 6))
    HStack(spacing: 4) {
      if let icon = style.icon { Image(systemName: icon).imageScale(.small).accessibilityHidden(true) }
      Text(chip.name).lineLimit(1)
    }
    .font(.caption.weight(.semibold))
    .foregroundStyle(chip.text.map { Color(hex: UInt32($0)) } ?? style.words)
    .padding(.horizontal, 7).padding(.vertical, 3)
    .background(chip.fill.map { Color(hex: UInt32($0)) } ?? style.fill, in: shape)
    .overlay { shape.strokeBorder(style.edge) }
  }
}

/// When it is due, and at the far edge how its grading stands, so that lines up down the list. Where the two don't fit
/// side by side, as in the largest text, one goes under the other.
struct WorkStanding: View {
  let piece: Rules.PhonePiece
  /// On To Grade, where the number beside the row says what waits.
  let toGrade: Bool

  private struct Said {
    let words: String
    let color: Color
    var weight = Font.Weight.semibold
  }

  /// Statuses are coloured words, not chips (docs/decisions/2026-12-06-phone-apps-one-family.md).
  private var said: [Said] {
    let all = [
      Said(words: toGrade ? "" : piece.waiting, color: .action),
      Said(words: piece.toReturn, color: LevelLook(2).text),
      Said(words: piece.missing, color: .missing),
      Said(words: piece.notIn, color: .ink2, weight: .regular),
      Said(words: piece.graded, color: .ink2, weight: .regular),
    ]
    return all.filter { !$0.words.isEmpty }
  }

  var body: some View {
    if !piece.due.isEmpty || !said.isEmpty {
      ViewThatFits(in: .horizontal) {
        HStack(alignment: .firstTextBaseline, spacing: 12) {
          due
          Spacer(minLength: 0)
          standing
        }
        .lineLimit(1)
        VStack(alignment: .leading, spacing: 4) {
          due
          standing
        }
      }
      .font(.footnote)
    }
  }

  @ViewBuilder private var due: some View {
    if !piece.due.isEmpty { Text(piece.due).foregroundStyle(Color.ink2) }
  }

  /// One text, never a ForEach: SwiftUI asks ViewThatFits for what is in it off the main thread, and a ForEach's
  /// closure, which is the main thread's, stops the app there.
  private var standing: some View {
    said.reduce(Text(verbatim: "")) { line, each in
      let words = Text(verbatim: each.words).fontWeight(each.weight).foregroundStyle(each.color)
      let gap = each.words == said.first?.words ? "" : "   "
      return Text("\(line)\(gap)\(words)")
    }
    .contentTransition(.numericText())
  }
}
