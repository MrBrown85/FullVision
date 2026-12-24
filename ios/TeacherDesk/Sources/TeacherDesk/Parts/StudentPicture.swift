import SwiftUI
import TeacherKit

/// A student's initials on their own colour. The name is beside it, so VoiceOver skips it.
struct StudentPicture: View {
  let student: Door.Student
  var isLarge = false

  var body: some View {
    Text(student.initials)
      .font(.system(size: isLarge ? Look.textLg : Look.text2xs, weight: .bold, design: .monospaced))
      .foregroundStyle(Look.onFill)
      .frame(width: isLarge ? 44 : 28, height: isLarge ? 44 : 28)
      .background(Look.colour(student.colour), in: .circle)
      .accessibilityHidden(true)
  }
}
