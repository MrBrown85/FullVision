import SwiftUI

/// The white box everything on the page sits in. One that can be pressed tints under the pointer.
struct Paper: ViewModifier {
  var isPressable = false
  @State private var isOver = false

  func body(content: Content) -> some View {
    let shape = RoundedRectangle(cornerRadius: Look.radius)
    content
      .background(isPressable && isOver ? Look.overlayHover : .clear, in: shape)
      .background(Look.surface, in: shape)
      .overlay { shape.strokeBorder(isPressable && isOver ? Look.dividerHeavy : Look.dividerMedium) }
      .shadow(color: .black.opacity(0.06), radius: 1.5, y: 1)
      .onHover { isOver = $0 }
      .animation(.easeOut(duration: Look.motionFast), value: isOver)
  }
}
