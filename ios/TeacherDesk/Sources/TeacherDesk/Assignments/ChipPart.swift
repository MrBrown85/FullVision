import SwiftUI
import TeacherKit

/// What a card says in a word or two, with its tip for the pointer (web/CardChip.tsx). A category's and a Core
/// Competency's colours are their own.
struct ChipPart: View {
  let chip: Rules.WorkChip

  private struct Style {
    var words = Look.text
    var fill = Color.clear
    var edge = Color.clear
    var line = StrokeStyle(lineWidth: 1)
    var weight = Font.Weight.semibold
    var across = Look.space2
    var icon: String?
  }

  private var style: Style {
    switch chip.look {
    case .category: Style(across: Look.space3)
    case .needs: Style(words: Look.score2Text, fill: Look.score2Bg)
    case .outline: Style(edge: Look.border)
    case .rubric: Style(edge: Look.border, icon: "tablecells")
    case .core: Style(line: StrokeStyle(lineWidth: 1.5), weight: .bold)
    case .blue: Style(words: Look.link, fill: Look.activeLight)
    case .draft: Style(words: Look.text2, edge: Look.dividerMedium, line: Look.draftLine, weight: .bold)
    case .missing: Style(words: Look.score1Text, across: 0, icon: "exclamationmark.triangle")
    case .toGrade: Style(words: Look.onFill, fill: Look.activeFill, weight: .bold)
    case .toReturn: Style(words: Look.demoPillText, fill: Look.demoPillBg, weight: .bold)
    case .plain: Style(words: Look.text2, across: 0)
    }
  }

  var body: some View {
    let (style, shape) = (style, RoundedRectangle(cornerRadius: Look.radius))
    HStack(spacing: Look.space1) {
      if let icon = style.icon { Image(systemName: icon).imageScale(.small).accessibilityHidden(true) }
      Text(chip.name).lineLimit(1)
    }
    .font(.system(size: Look.textXs, weight: style.weight))
    .foregroundStyle(own(chip.words) ?? style.words)
    .padding(.horizontal, style.across)
    .frame(minHeight: 20)
    .background(own(chip.fill) ?? style.fill, in: shape)
    .overlay { shape.strokeBorder(own(chip.edge) ?? style.edge, style: style.line) }
    .help(chip.about == chip.name || chip.tip.isEmpty ? chip.tip : "\(chip.about)\n\(chip.tip)")
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(chip.name)  // The rules' own `spoken`, which has the tip too, once a chip comes with it.
  }

  private func own(_ css: String) -> Color? { Look.given(css).map { Color(nsColor: $0) } }
}

extension Look {
  /// Round what only the teacher sees.
  static let draftLine = StrokeStyle(lineWidth: 1.5, dash: [4.5, 3])
}
