import SwiftUI
import TeacherKit

/// One line under the grid: what the colours and marks mean, and only the marks this class can have (model/key.ts).
struct GradebookKey: View {
  let entries: [Rules.KeyEntry]

  var body: some View {
    Wrapping(across: Look.space4, down: Look.space2) {
      ForEach(entries, id: \.mark) { entry in
        HStack(spacing: Look.space1) {
          mark(entry.mark)
          Text(entry.name)
        }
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
    case .missing: pill(Shared.missingMark, Look.score1Dark)
    case .excused: pill(Shared.excusedMark, Look.accentPurple)
    case .late: pill(Shared.lateMark, Look.markLate)
    case .separate: pill(Shared.separateMark, Look.markSeparate)
    case .none: Text("—").fontWeight(.bold).foregroundStyle(Look.text3)
    case .draft:
      RoundedRectangle(cornerRadius: 4)
        .strokeBorder(Look.mark3, style: StrokeStyle(lineWidth: 1.5, dash: [4, 3]))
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

  private func pill(_ text: String, _ fill: Color) -> some View {
    Text(text)
      .font(.system(size: Look.textXs, weight: .bold))
      .foregroundStyle(Look.onMark)
      .padding(.horizontal, Look.space1)
      .frame(minWidth: 16, minHeight: 16)
      .background(fill, in: .rect(cornerRadius: 4))
  }
}

/// Lays its parts side by side, and starts a new line when the next won't fit.
private struct Wrapping: Layout {
  let across: CGFloat
  let down: CGFloat

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let lines = placed(subviews, in: proposal.width ?? .infinity)
    return CGSize(width: lines.map(\.maxX).max() ?? 0, height: lines.map(\.maxY).max() ?? 0)
  }

  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
    for (part, box) in zip(subviews, placed(subviews, in: bounds.width)) {
      part.place(at: CGPoint(x: bounds.minX + box.minX, y: bounds.minY + box.minY), proposal: .unspecified)
    }
  }

  private func placed(_ parts: Subviews, in width: CGFloat) -> [CGRect] {
    var at = CGPoint.zero
    var tall: CGFloat = 0
    return parts.map { part in
      let size = part.sizeThatFits(.unspecified)
      if at.x > 0, at.x + size.width > width { (at, tall) = (CGPoint(x: 0, y: at.y + tall + down), 0) }
      defer { (at.x, tall) = (at.x + size.width + across, max(tall, size.height)) }
      return CGRect(origin: at, size: size)
    }
  }
}
