import SwiftUI
import TeacherKit

/// What was just done, with a button that takes it back. It goes by itself after ten seconds (ui/UndoMessage.tsx).
struct UndoMessage: View {
  let words: String
  /// Nil when there is nothing to take back: a list was copied, or a file is being made.
  let undo: (() -> Void)?
  var button = Shared.undo

  /// Room left under it.
  static let under: CGFloat = 24

  /// It rises and fades in by itself, whatever page it is on, and is gone at once.
  @State private var hasArrived = false
  @Environment(\.accessibilityReduceMotion) private var isStill
  @Environment(\.colorScheme) private var look
  @Environment(\.colorSchemeContrast) private var contrast
  private let edge = Look.onFill.opacity(0.3)

  var body: some View {
    HStack(spacing: Look.space3) {
      if !words.isEmpty { Text(words) }
      if let undo {
        Button(button, action: undo).buttonStyle(UndoPress(edge: edge))
      }
    }
    .font(.system(size: Look.textMd))
    .foregroundStyle(Look.onFill)
    .padding(.horizontal, Look.space5)
    .padding(.vertical, 10)
    .onSurface(Look.radius, Look.shadowLg, fill: Look.message)
    // In dark it is near the colour of the card behind it.
    .overlay {
      if look == .dark || contrast == .increased { RoundedRectangle(cornerRadius: Look.radius).strokeBorder(edge) }
    }
    .padding(.bottom, Self.under)
    .offset(y: hasArrived || isStill ? 0 : 12)
    .opacity(hasArrived || isStill ? 1 : 0)
    .onAppear { withAnimation(isStill ? nil : .easeOut(duration: Look.durationNormal)) { hasArrived = true } }
    .transition(.identity)
    .accessibilityElement(children: .contain)
  }
}

private struct UndoPress: ButtonStyle {
  let edge: Color

  func makeBody(configuration: Configuration) -> some View {
    Face(edge: edge, isPressed: configuration.isPressed) { configuration.label }
  }

  private struct Face<Words: View>: View {
    let edge: Color
    let isPressed: Bool
    @ViewBuilder let words: Words
    @State private var isOver = false

    var body: some View {
      words
        .font(.system(size: Look.textBase, weight: .semibold))
        .padding(.horizontal, Look.space3)
        .padding(.vertical, Look.space1)
        .background(isOver ? Look.onFill.opacity(0.15) : .clear, in: .rect(cornerRadius: Look.radiusXs))
        .overlay { RoundedRectangle(cornerRadius: Look.radiusXs).strokeBorder(edge) }
        .contentShape(.rect)
        .opacity(isPressed ? 0.7 : 1)
        .animation(Look.easeOut(Look.durationMicro), value: isPressed)
        .onHover { isOver = $0 }
    }
  }
}
