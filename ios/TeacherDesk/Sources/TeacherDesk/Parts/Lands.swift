import SwiftUI

extension View {
  /// A button the keyboard can be put on, though macOS keeps it for boxes and lists. Return and Space press it.
  func lands(_ asked: Int, press: @escaping () -> Void) -> some View { modifier(Lands(asked: asked, press: press)) }
}

private struct Lands: ViewModifier {
  let asked: Int
  let press: () -> Void
  @FocusState private var isIn: Bool
  @AccessibilityFocusState private var isRead: Bool

  func body(content: Content) -> some View {
    content
      .focusable(false)
      .accessibilityFocused($isRead)
      .background {
        Color.clear.contentShape(.rect).focusable().focused($isIn)
          .onKeyPress(keys: [.return, .space], phases: .down) { _ in
            press()
            return .handled
          }
          .accessibilityHidden(true)
      }
      .onChange(of: asked, initial: true) { _, now in if now > 0 { Task { (isIn, isRead) = (true, true) } } }
  }
}
