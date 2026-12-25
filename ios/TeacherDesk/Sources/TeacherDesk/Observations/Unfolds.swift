import SwiftUI

/// Opens from nothing to its own height in 200 ms, as the web's follow-ups and bulletin box do (FollowUps.module.css,
/// Composer.module.css). Under Reduce Motion it is there at once, or fades in where `fades`. It goes at once.
struct Unfolds: ViewModifier {
  var fades = false
  @State private var height: CGFloat = 0
  @State private var isOpen = false
  /// Open all the way: its height is its own again, and nothing of it is cut off.
  @State private var isDone = false
  @Environment(\.accessibilityReduceMotion) private var isStill

  /// --motion-ease
  static let ease = Animation.timingCurve(0.2, 0.7, 0.2, 1, duration: 0.2)

  func body(content: Content) -> some View {
    content
      .fixedSize(horizontal: false, vertical: true)
      .onGeometryChange(for: CGFloat.self, of: \.size.height) {
        height = $0
        if !isOpen, $0 > 0 { open() }
      }
      .frame(height: isDone || isStill ? nil : isOpen ? height : 0, alignment: .top)
      .clipShape(Cut(isOn: !isDone && !isStill))
      .opacity(fades && !isOpen ? 0 : 1)
  }

  private func open() {
    let motion: Animation? =
      isStill ? (fades ? .timingCurve(0.2, 0.7, 0.2, 1, duration: Look.motionFast) : nil) : Self.ease
    withAnimation(motion) {
      isOpen = true
    } completion: {
      isDone = true
    }
  }

  private struct Cut: Shape {
    let isOn: Bool
    func path(in rect: CGRect) -> Path { Path(isOn ? rect : rect.insetBy(dx: -2000, dy: -2000)) }
  }
}
