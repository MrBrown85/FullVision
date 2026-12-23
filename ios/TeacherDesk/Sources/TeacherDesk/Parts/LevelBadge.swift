import SwiftUI
import TeacherKit

/// The Small Level Badge: a grade's words on a tint of its level.
struct LevelBadge: View {
  let badge: Door.RosterBadge

  var body: some View {
    Text(badge.text)
      .font(.system(size: Look.textXs, weight: .bold, design: .monospaced))
      .foregroundStyle(Look.level(badge.level))
      .padding(.horizontal, Look.space2)
      .padding(.vertical, 2)
      .background(tint, in: .rect(cornerRadius: Look.radiusXs))
      .fixedSize()
      .help(badge.title)
      .accessibilityLabel(badge.title.isEmpty ? badge.text : badge.title)
  }

  private var tint: Color {
    badge.level == 0 ? .clear : Look.level(badge.level).opacity(badge.level == 4 ? 0.12 : 0.1)
  }
}
