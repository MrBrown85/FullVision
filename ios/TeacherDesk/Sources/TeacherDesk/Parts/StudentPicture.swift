import SwiftUI
import TeacherKit

/// A student's initials on their own colour. The name is beside it, so VoiceOver skips it.
struct StudentPicture: View {
  let student: Door.Student
  var isLarge = false
  /// In a chip.
  var isSmall = false

  var body: some View {
    let side: CGFloat = isLarge ? 44 : isSmall ? 18 : 28
    return Text(student.initials)
      .font(.system(size: isLarge ? Look.textLg : isSmall ? 9 : Look.text2xs, weight: .bold, design: .monospaced))
      .foregroundStyle(Look.onFill)
      .frame(width: side, height: side)
      .background(Look.colour(student.colour), in: .circle)
      .accessibilityHidden(true)
  }
}
