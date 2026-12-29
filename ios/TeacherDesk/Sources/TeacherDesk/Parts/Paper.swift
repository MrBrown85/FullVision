import SwiftUI

/// The white box everything on the page sits in (ui/Card.module.css, `surface`). One that can be pressed tints under the
/// pointer. On the page that keeps the Mac's look it has an edge as well, and a fainter shadow.
struct Paper: ViewModifier {
  var isPressable = false
  var radius = Look.radius
  @State private var isOver = false
  @Environment(\.keepsMacLook) private var keepsMacLook

  func body(content: Content) -> some View {
    let isLit = isPressable && isOver
    let shape = RoundedRectangle(cornerRadius: radius)
    let tinted = content.background(isLit ? Look.overlayHover : .clear, in: shape)
    Group {
      if keepsMacLook {
        tinted
          .background(Look.surface, in: shape)
          .overlay { shape.strokeBorder(isLit ? Look.dividerHeavy : Look.dividerMedium) }
          .shadow(color: .black.opacity(0.06), radius: 1.5, y: 1)
      } else {
        tinted.onSurface(radius, Look.shadowSm, edge: isLit ? Look.dividerHeavy : nil)
      }
    }
    .onHover { isOver = $0 }
    .animation(Look.easeOut(Look.motionFast), value: isOver)
  }
}

/// A card with a title: Class Settings' and Settings' (ui/Card.tsx).
struct Card<Inside: View>: View {
  var title = ""
  @ViewBuilder let inside: Inside

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space4) {
      if !title.isEmpty {
        Text(title).font(.system(size: Look.textLg, weight: .semibold)).accessibilityAddTraits(.isHeader)
      }
      inside
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .modifier(CardLook())
  }
}

/// A card's ground and the room inside it, for one that draws its own top.
struct CardLook: ViewModifier {
  func body(content: Content) -> some View {
    content
      .padding(.top, Look.space5)
      .padding([.horizontal, .bottom], Look.space6)
      .modifier(Paper(radius: Look.radiusXl))
  }
}
