import SwiftUI
import TeacherKit

/// One line under the grid: what the colours and marks mean, and only the marks this class can have (model/key.ts).
struct GradebookKey: View {
  let entries: [Rules.KeyEntry]

  var body: some View {
    Wrapping(across: Look.space4, down: Look.space2) {
      ForEach(entries, id: \.mark) { entry in
        HStack(spacing: [.toGrade, .photos, .asked].contains(entry.mark) ? Look.space2 : Look.space1) {
          mark(entry.mark)
          Text(entry.name)
        }
        // As tall as the tallest, each in the middle of its line.
        .frame(minHeight: 20)
        // The four levels stand a little apart from the marks.
        .padding(.trailing, entry.mark == .level4 ? 6 + Look.space4 : 0)
      }
    }
    .font(.system(size: 12))
    .padding(.horizontal, Look.space3)
    .padding(.top, Look.space2)
    .frame(maxWidth: .infinity, alignment: .leading)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Rules.GradebookLabels.key)
  }

  @ViewBuilder
  private func mark(_ mark: Rules.KeyEntry.Mark) -> some View {
    switch mark {
    case .level1: swatch(Look.mark1)
    case .level2: swatch(Look.mark2)
    case .level3: swatch(Look.mark3)
    case .level4: swatch(Look.mark4)
    case .missing: pill(Shared.missingMark, Look.score1Dark, height: 20)
    case .excused: pill(Shared.excusedMark, Look.accentPurple, height: 20)
    case .late: pill(Shared.lateMark, Look.markLate)
    case .separate: pill(Shared.separateMark, Look.markSeparate)
    case .none: Text("—").fontWeight(.bold).foregroundStyle(Look.text3)
    case .draft:
      RoundedRectangle(cornerRadius: 4)
        .strokeBorder(Look.mark3Words, style: StrokeStyle(lineWidth: 1.5, dash: [4, 3]))
        .frame(width: 22, height: 14)
    case .toGrade:
      Image(systemName: "tray")
        .font(.system(size: 11, weight: .bold))
        .foregroundStyle(Look.onFill)
        .frame(width: 22, height: 18)
        .background(Look.activeFill, in: .rect(cornerRadius: 4))
    case .photos:
      Image(systemName: "camera").font(.system(size: 9, weight: .bold)).foregroundStyle(Look.active)
    case .revising:
      Image(systemName: "arrow.counterclockwise").font(.system(size: 9, weight: .bold)).foregroundStyle(Look.text2)
    case .asked:
      Circle().fill(Look.markQuestion).frame(width: 7, height: 7)
    }
  }

  private func swatch(_ colour: Color) -> some View {
    RoundedRectangle(cornerRadius: 3).fill(colour).frame(width: 12, height: 12)
  }

  private func pill(_ text: String, _ fill: Color, height: CGFloat = 16) -> some View {
    Text(text)
      .font(.system(size: Look.textXs, weight: .bold))
      .foregroundStyle(Look.onMark)
      .padding(.horizontal, Look.space1)
      .frame(minWidth: 16, minHeight: height)
      .background(fill, in: .rect(cornerRadius: 4))
  }
}
