import SwiftUI

/// The house look (docs/design.md), from the web's own tokens (Look+Made.swift). Apple's controls keep Apple's look.
enum Look {
  /// A colour by day and by night, each with its strength.
  static func colour(_ day: UInt32, _ strength: Double, dark night: UInt32, _ nightStrength: Double) -> Color {
    let (light, dark) = (solid(day, strength), solid(night, nightStrength))
    #if os(macOS)
      return Color(nsColor: NSColor(name: nil) { $0.bestMatch(from: [.aqua, .darkAqua]) == .darkAqua ? dark : light })
    #else
      return Color(uiColor: UIColor { $0.userInterfaceStyle == .dark ? dark : light })
    #endif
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
