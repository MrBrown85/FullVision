import SwiftUI
import TeacherKit

/// What was given for a piece of work, or To Grade. A grade kept back has a dashed edge, and says so.
struct WorkMark: View {
  let mark: String
  let level: Double
  let isToGrade: Bool
  let isDraft: Bool
  var isSmall = false

  var body: some View {
    if !mark.isEmpty {
      let ink = isToGrade ? Look.link : level == 0 ? Look.text2 : Look.markWords(level)
      let fill = isToGrade ? Look.activeLight : level == 0 ? Look.surface2 : Look.markSoft(level)
      Text(mark)
        .font(.system(size: isSmall ? Look.textXs : Look.textSm, weight: .bold))
        .foregroundStyle(ink)
        .padding(.horizontal, isSmall ? 6 : Look.space2)
        .padding(.vertical, 2)
        .background(fill, in: .rect(cornerRadius: 6))
        .overlay {
          if isDraft {
            RoundedRectangle(cornerRadius: 6).strokeBorder(ink, style: StrokeStyle(lineWidth: 1, dash: [3]))
          }
        }
        .fixedSize()
        .help(isDraft ? Rules.StudentLabels.draftTip : "")
    }
  }
}
