import AppKit
import SwiftUI
import TeacherKit

/// What was just done, with a button that takes it back. It goes by itself after ten seconds (ui/UndoMessage.tsx).
struct UndoMessage: View {
  let words: String
  /// Nil when there is nothing to take back: a list was copied, or a file is being made.
  let undo: (() -> Void)?

  /// Room left under it.
  static let under: CGFloat = 24

  private let edge = Look.onFill.opacity(0.3)

  /// Nothing in light, unless Increase Contrast is on.
  private static let around = Color(
    nsColor: NSColor(name: nil) { look in
      let looks: [NSAppearance.Name] = [
        .aqua, .darkAqua, .accessibilityHighContrastAqua, .accessibilityHighContrastDarkAqua,
      ]
      return look.bestMatch(from: looks) == .aqua ? .clear : .white.withAlphaComponent(0.3)
    })

  var body: some View {
    HStack(spacing: 12) {
      if !words.isEmpty { Text(words) }
      if let undo {
        Button(Shared.undo, action: undo)
          .buttonStyle(.plain)
          .font(.system(size: Look.textBase, weight: .semibold))
          .padding(.horizontal, 12)
          .padding(.vertical, 4)
          .overlay { RoundedRectangle(cornerRadius: Look.radiusXs).strokeBorder(edge) }
          .contentShape(.rect)
      }
    }
    .font(.system(size: Look.textMd))
    .foregroundStyle(Look.onFill)
    .padding(.horizontal, 20)
    .padding(.vertical, 10)
    .background(Look.message, in: .rect(cornerRadius: Look.radius))
    // In dark it is near the colour of the card behind it.
    .overlay { RoundedRectangle(cornerRadius: Look.radius).strokeBorder(Self.around) }
    .shadow(color: .black.opacity(0.12), radius: 16, y: 8)
    .padding(.bottom, Self.under)
    .transition(.offset(y: 12).combined(with: .opacity))
    .accessibilityElement(children: .contain)
  }
}
