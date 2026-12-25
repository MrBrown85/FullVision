import SwiftUI

/// The white box everything on the page sits in (ui/Card.module.css, `surface`). One that can be pressed tints under the
/// pointer. The Dashboard's have an edge too (features/dashboard/web/Dashboard.module.css, `paper`).
struct Paper: ViewModifier {
  var isPressable = false
  var hasEdge = false
  var radius = Look.radius
  @State private var isOver = false

  func body(content: Content) -> some View {
    let isLit = isPressable && isOver
    content
      .background(isLit ? Look.overlayHover : .clear, in: .rect(cornerRadius: radius))
      .onSurface(radius, Look.shadowSm, edge: isLit ? Look.dividerHeavy : hasEdge ? Look.dividerMedium : nil)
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
