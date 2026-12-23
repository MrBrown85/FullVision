import SwiftUI

/// A button the card's whole width.
struct WideButton: ButtonStyle {
  let words: Color
  let fill: Color
  let edge: Color

  @Environment(\.isEnabled) private var isEnabled

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .font(.system(size: Look.textBase, weight: .medium))
      .foregroundStyle(words)
      .frame(maxWidth: .infinity, minHeight: 40)
      .background(fill, in: .rect(cornerRadius: 10))
      .overlay { RoundedRectangle(cornerRadius: 10).strokeBorder(edge) }
      .brightness(configuration.isPressed ? -0.08 : 0)
      .opacity(isEnabled ? 1 : 0.5)
      .contentShape(.rect(cornerRadius: 10))
  }
}

/// Blue words that do something.
struct WordsButton: ButtonStyle {
  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .font(.system(size: Look.textSm, weight: .medium))
      .foregroundStyle(Look.link)
      .opacity(configuration.isPressed ? 0.6 : 1)
      .padding(.vertical, Look.space1)
      .contentShape(.rect)
  }
}

extension ButtonStyle where Self == WideButton {
  static func wide(_ words: Color = Look.text, on fill: Color = Look.surface, edge: Color? = nil) -> WideButton {
    WideButton(words: words, fill: fill, edge: edge ?? (fill == Look.surface ? Look.border : .clear))
  }
}

extension ButtonStyle where Self == WordsButton {
  static var words: WordsButton { WordsButton() }
}

/// The logo's four bars (favicon.svg), white, each with its own strength.
struct Bars: View {
  let strengths: [Double]

  var body: some View {
    Canvas { context, size in
      context.scaleBy(x: size.width / 64, y: size.height / 64)
      for (index, strength) in strengths.enumerated() {
        let bar = CGRect(
          x: 13 + 10 * Double(index), y: 38 - 7 * Double(index), width: 8, height: 10 + 7 * Double(index))
        context.fill(Path(roundedRect: bar, cornerRadius: 2), with: .color(.white.opacity(strength)))
      }
    }
  }
}
