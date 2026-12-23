import SwiftUI
import TeacherKit

/// What a card says in a word or two, with what that means for the pointer and for VoiceOver (web/CardChip.tsx). A
/// category's and a Core Competency's colours are their own.
struct ChipPart: View {
  let chip: Rules.WorkChip

  var body: some View {
    HStack(spacing: Look.space1) {
      if let icon { Image(systemName: icon).imageScale(.small).accessibilityHidden(true) }
      Text(chip.name).lineLimit(1)
    }
    .font(.system(size: Look.textXs, weight: isStrong ? .bold : .semibold))
    .foregroundStyle(own(chip.words) ?? words)
    .padding(.horizontal, across)
    .frame(minHeight: 20)
    .background(own(chip.fill) ?? fill, in: shape)
    .overlay { edge }
    .help(tip)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(chip.tip.isEmpty ? chip.name : "\(chip.name), \(chip.about): \(chip.tip)")
  }

  private var shape: RoundedRectangle { RoundedRectangle(cornerRadius: Look.radius) }
  private var tip: String {
    chip.tip.isEmpty || chip.about == chip.name ? chip.tip : "\(chip.about)\n\(chip.tip)"
  }

  private func own(_ css: String) -> Color? { Look.given(css).map { Color(nsColor: $0) } }

  private var icon: String? {
    switch chip.look {
    case .rubric: "tablecells"
    case .missing: "exclamationmark.triangle"
    default: nil
    }
  }

  private var isStrong: Bool { [.core, .draft, .toGrade, .toReturn].contains(chip.look) }

  private var across: CGFloat {
    switch chip.look {
    case .missing, .plain: 0
    case .category: Look.space3
    default: Look.space2
    }
  }

  private var words: Color {
    switch chip.look {
    case .needs: Look.score2Text
    case .draft, .plain: Look.text2
    case .blue: Look.link
    case .missing: Look.score1Text
    case .toGrade: Look.onFill
    case .toReturn: Look.demoPillText
    default: Look.text
    }
  }

  private var fill: Color {
    switch chip.look {
    case .needs: Look.score2Bg
    case .blue: Look.activeLight
    case .toGrade: Look.activeFill
    case .toReturn: Look.demoPillBg
    default: .clear
    }
  }

  @ViewBuilder private var edge: some View {
    switch chip.look {
    case .outline, .rubric: shape.strokeBorder(Look.border)
    case .core: shape.strokeBorder(own(chip.edge) ?? Look.border, lineWidth: 1.5)
    case .draft: shape.strokeBorder(Look.dividerMedium, style: StrokeStyle(lineWidth: 1.5, dash: [4.5, 3]))
    default: EmptyView()
    }
  }
}
