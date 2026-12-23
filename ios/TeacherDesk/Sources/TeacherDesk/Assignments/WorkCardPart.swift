import SwiftUI
import TeacherKit

/// One piece of work: what it is, when, and how its marking stands. Its heading opens it (web/AssignmentCard.tsx).
struct WorkCardPart: View {
  let card: Rules.WorkCard
  /// Under a folder's heading, or the page's own in a class with none.
  let level: AccessibilityHeadingLevel
  /// This work in today's FullVision, where it is graded, edited and returned.
  let today: URL
  let head: FoldHead

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      heading
      if card.isOpen { inside }
    }
    .background {
      let shape = RoundedRectangle(cornerRadius: Look.radiusLg)
      // Only the teacher sees a Draft.
      if card.isDraft {
        shape.strokeBorder(Look.dividerMedium, style: Look.draftLine)
      } else {
        shape.fill(Look.surface).shadow(color: .black.opacity(0.06), radius: 1, y: 1)
      }
    }
  }

  private var heading: some View {
    HStack(spacing: Look.space3) {
      VStack(alignment: .leading, spacing: Look.space2) {
        Text(card.title)
          .font(.system(size: Look.textLg, weight: .bold))
          .foregroundStyle(card.isDraft ? Look.text2 : Look.text)
          .fixedSize(horizontal: false, vertical: true)
          .accessibilityAddTraits(.isHeader)
          .accessibilityHeading(level)
          .overlay { FoldButton(name: head.name, isOpen: card.isOpen, press: head.press) }
        Wrapping(across: Look.space2, down: Look.space2) {
          ForEach(card.chips, id: \.self) { ChipPart(chip: $0) }
          if !card.dates.isEmpty { Text(card.dates).font(.system(size: Look.textSm)).frame(minHeight: 20) }
          ForEach(card.counts, id: \.self) { ChipPart(chip: $0) }
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      Chevron(isOpen: card.isOpen).foregroundStyle(Look.text3)
    }
    .padding(.horizontal, Look.space4)
    .padding(.vertical, Look.space3)
    .modifier(head)
  }

  private var inside: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      if !card.body.isEmpty {
        Text(card.body)
          .font(.system(size: Look.textBase))
          .lineSpacing(4)
          .foregroundStyle(Look.text2)
          .textSelection(.enabled)
          .fixedSize(horizontal: false, vertical: true)
          .frame(maxWidth: 560, alignment: .leading)
      }
      ForEach(card.means, id: \.self) { line in
        Text(line)
          .font(.system(size: Look.textSm))
          .foregroundStyle(Look.text2)
          .fixedSize(horizontal: false, vertical: true)
      }
      Link(Rules.AssignmentsLabels.openInTodays, destination: today)
        .font(.system(size: Look.textSm, weight: .medium))
        .foregroundStyle(Look.link)
        .frame(maxWidth: .infinity, alignment: .trailing)
    }
    .padding([.horizontal, .bottom], Look.space4)
  }
}
