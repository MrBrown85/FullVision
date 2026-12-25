import SwiftUI

/// The house look (docs/design.md), from the web's own tokens (Look+Made.swift). Apple's controls keep Apple's look.
enum Look {
  /// One of a shadow's layers: how far it falls, its blur, and its strength by day and by night.
  struct Shade {
    let down: CGFloat
    let blur: CGFloat
    let colour: Color

    init(down: CGFloat, blur: CGFloat, _ strength: Double, dark: Double) {
      (self.down, self.blur, colour) = (down, blur, Look.colour(0x000000, strength, dark: 0x000000, dark))
    }
  }

  static let shadowNone = [Shade(down: 0, blur: 0, 0, dark: 0), Shade(down: 0, blur: 0, 0, dark: 0)]

  /// A colour by day and by night, each with its strength.
  static func colour(_ day: UInt32, _ strength: Double, dark night: UInt32, _ nightStrength: Double) -> Color {
    let (light, dark) = (solid(day, strength), solid(night, nightStrength))
    return Color(nsColor: NSColor(name: nil) { $0.bestMatch(from: [.aqua, .darkAqua]) == .darkAqua ? dark : light })
  }

  private static func solid(_ hex: UInt32, _ strength: Double) -> NSColor {
    NSColor(
      srgbRed: Double(hex >> 16 & 255) / 255, green: Double(hex >> 8 & 255) / 255, blue: Double(hex & 255) / 255,
      alpha: strength)
  }

  /// A student's own colour, as the door gives it: "#2e7d32".
  static func colour(_ hex: String) -> Color {
    Color(nsColor: solid(UInt32(hex.dropFirst(), radix: 16) ?? 0, 1))
  }

  /// A level's colour in the grid and on a chart, 1 to 4, then the words on it, and its pale fill. No level is the quiet
  /// grey of a dash.
  static func mark(_ level: Double) -> Color {
    switch level {
    case 1: mark1
    case 2: mark2
    case 3: mark3
    case 4: mark4
    default: text3
    }
  }
  static func markWords(_ level: Double) -> Color {
    switch level {
    case 1: score1Text  // --mark-1-words
    case 2: mark2Words
    case 3: mark3Words
    case 4: mark4Words
    default: text3
    }
  }
  static func markSoft(_ level: Double) -> Color {
    switch level {
    case 1: score1Bg
    case 2: mark2Soft
    case 3: mark3Soft
    case 4: mark4Soft
    default: bg
    }
  }

  /// A level's colour, 1 to 4. 0 is no level, and has the grey of the words around it.
  static func level(_ level: Double, none: Color = text2) -> Color {
    switch level {
    case 1: score1
    case 2: score2
    case 3: score3
    case 4: score4
    default: none
    }
  }
}

extension View {
  /// One of the house shadows: `Look.shadowSm`, `shadowMd` or `shadowLg`. Each has two layers.
  func shaded(_ shades: [Look.Shade]) -> some View {
    let (near, far) = (shades[1], shades[0])
    return shadow(color: near.colour, radius: near.blur, y: near.down)
      .shadow(color: far.colour, radius: far.blur, y: far.down)
  }
}
