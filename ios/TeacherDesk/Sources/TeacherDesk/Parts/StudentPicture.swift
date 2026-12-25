import SwiftUI
import TeacherKit

/// A student's initials on their own colour. The name is beside it, so VoiceOver skips it.
struct StudentPicture: View {
  let student: Door.Student
  var isLarge = false
  /// Beside the name at the top of Write Comments.
  var isSquare = false
  /// In a chip.
  var isSmall = false

  var body: some View {
    let side: CGFloat = isLarge ? 44 : isSquare ? 40 : isSmall ? 18 : 28
    Text(student.initials)
      .font(
        isSquare
          ? .system(size: Look.textMd, weight: .bold)
          : .system(size: isLarge ? Look.textLg : isSmall ? 9 : Look.text2xs, weight: .bold, design: .monospaced)
      )
      .foregroundStyle(Look.onFill)
      .frame(width: side, height: side)
      .background(Look.colour(student.colour), in: .rect(cornerRadius: isSquare ? Look.radius : side / 2))
      .accessibilityHidden(true)
  }
}
