import SwiftUI
import TeacherKit

/// The Small Level Badge: a grade's words on a tint of its level.
struct LevelBadge: View {
  let badge: Door.RosterBadge

  var body: some View {
    Text(badge.text)
      .font(.system(size: Look.textXs, weight: .bold, design: .monospaced))
      .foregroundStyle(badge.level == 0 ? Look.level(0) : Look.markWords(badge.level))
      .padding(.horizontal, Look.space2)
      .padding(.vertical, 2)
      .background(tint, in: .rect(cornerRadius: Look.radiusXs))
      .fixedSize()
      .help(badge.title)
      .accessibilityLabel(badge.title.isEmpty ? badge.text : badge.title)
  }

  private var tint: Color {
    switch badge.level {
    case 1: Look.mark1Tint
    case 2: Look.mark2Tint
    case 3: Look.mark3Tint
    case 4: Look.mark4Tint
    default: .clear
    }
  }
}
