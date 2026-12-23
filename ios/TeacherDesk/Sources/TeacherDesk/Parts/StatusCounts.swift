import SwiftUI
import TeacherKit

/// M, EXC or L, as it is on a score in the grid (ui/StatusMark.tsx).
struct StatusMark: View {
  let mark: String

  var body: some View {
    Text(mark)
      .font(.system(size: Look.textXs, weight: .bold))
      .foregroundStyle(Look.onMark)
      .padding(.horizontal, Look.space1)
      .padding(.vertical, 1)
      .background(fill, in: .rect(cornerRadius: Look.radiusXs))
      .fixedSize()
  }

  private var fill: Color {
    switch mark {
    case Shared.missingMark: Look.score1Dark
    case Shared.excusedMark: Look.accentPurple
    default: Look.markLate
    }
  }
}

/// How many are Missing, Excused and Late, each only if there are any (ui/StatusCounts.tsx).
struct StatusCounts: View {
  let standing: Door.Standing

  var body: some View {
    count(Shared.missingMark, Shared.missing, standing.missing.count)
    count(Shared.excusedMark, Shared.excused, standing.excused.count)
    count(Shared.lateMark, Shared.late, standing.late.count)
  }

  @ViewBuilder private func count(_ mark: String, _ name: String, _ count: Int) -> some View {
    if count > 0 {
      HStack(spacing: Look.space1) {
        StatusMark(mark: mark).accessibilityHidden(true)
        Text("\(count) \(name)").fixedSize()
      }
    }
  }

  /// Whether it has anything to show.
  static func has(_ standing: Door.Standing) -> Bool {
    !(standing.missing.isEmpty && standing.excused.isEmpty && standing.late.isEmpty)
  }
}
