import SwiftUI

/// One layer of a shadow, in the web's own numbers: how far it falls, its blur, and how much wider than its box it is.
struct Shade {
  let colour: Color
  let y: CGFloat
  let blur: CGFloat
  let spread: CGFloat

  init(_ colour: Color, y: CGFloat, blur: CGFloat, spread: CGFloat) {
    (self.colour, self.y, self.blur, self.spread) = (colour, y, blur, spread)
  }
}

extension View {
  /// Casts one of the house shadows: `Look.shadowSm`, `shadowMd`, `shadowLg` or `shadowPanel`. On a box, put it on what
  /// is behind the words (`onSurface`), or each letter is given one too.
  func shaded(_ shades: [Shade]) -> some View { modifier(Shaded(shades: shades)) }

  /// The white ground of a card, a menu or a box, with its corners, its shadow and, if it has one, its edge.
  func onSurface(
    _ radius: CGFloat, _ shades: [Shade] = [], edge: Color? = nil, fill: Color = Look.surface
  ) -> some View {
    let shape = RoundedRectangle(cornerRadius: radius)
    return background { shape.fill(fill).shaded(shades) }
      .overlay { if let edge { shape.strokeBorder(edge).allowsHitTesting(false) } }
  }
}

private struct Shaded: ViewModifier {
  let shades: [Shade]

  func body(content: Content) -> some View {
    let falls = shades.filter { $0.blur > 0 }
    content
      .shadow(color: falls.first?.colour ?? .clear, radius: (falls.first?.blur ?? 0) / 2, y: falls.first?.y ?? 0)
      .shadow(
        color: falls.count > 1 ? falls[1].colour : .clear, radius: falls.count > 1 ? falls[1].blur / 2 : 0,
        y: falls.count > 1 ? falls[1].y : 0)
  }
}
