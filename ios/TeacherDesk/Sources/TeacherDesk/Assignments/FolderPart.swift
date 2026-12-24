import SwiftUI
import TeacherKit

/// A module's work under its name, tinted its colour. Work in no module is under a plain heading, faded with none.
struct FolderPart<Card: View>: View {
  let folder: Rules.WorkFolder
  let head: FoldHead
  @ViewBuilder let card: (Rules.WorkCard) -> Card

  private var colour: Color? { Look.given(folder.colour).map { Color(nsColor: $0) } }

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      heading
      if folder.isOpen {
        ForEach(folder.cards, id: \.key, content: card)
        if !folder.hint.isEmpty {
          Text(folder.hint).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
            .padding(.horizontal, Look.space1)
        }
      }
    }
    .padding(.top, colour == nil ? Look.space2 : Look.space3)
    .padding([.horizontal, .bottom], colour == nil ? 0 : Look.space3)
    .background {
      if let colour {
        RoundedRectangle(cornerRadius: Look.radiusXl).fill(colour.opacity(0.07)).strokeBorder(Look.dividerMedium)
      }
    }
    .opacity(colour == nil && folder.cards.isEmpty ? 0.55 : 1)
  }

  private var heading: some View {
    HStack(spacing: Look.space3) {
      Chevron(isOpen: folder.isOpen)
      if let colour { RoundedRectangle(cornerRadius: 5).fill(colour).frame(width: 16, height: 16) }
      Text(folder.name)
        .font(.system(size: Look.textMd, weight: .bold))
        .accessibilityAddTraits(.isHeader)
        .accessibilityHeading(.h2)
        .overlay { head.triangle(isOpen: folder.isOpen) }
      if !folder.count.isEmpty {
        Text(folder.count)
          .font(.system(size: Look.textXs, weight: .semibold))
          .padding(.horizontal, Look.space2)
          .padding(.vertical, 2)
          .background(colour == nil ? Look.overlayHover : Look.surface, in: .rect(cornerRadius: Look.radius))
      }
      Spacer(minLength: 0)
    }
    .padding(.horizontal, Look.space1)
    .frame(minHeight: 30)
    .modifier(head)
  }
}

/// The arrow of something that opens: down when it is open.
struct Chevron: View {
  let isOpen: Bool

  var body: some View {
    Image(systemName: "chevron.down")
      .imageScale(.small)
      .rotationEffect(.degrees(isOpen ? 0 : -90))
      .accessibilityHidden(true)
  }
}
