import SwiftUI

// The web page's colours (shared/tokens.css and s/page-view.css), by the same values. The app is always light, as the
// student page is.
extension Color {
  public init(hex: UInt32) {
    self.init(red: Double(hex >> 16 & 255) / 255, green: Double(hex >> 8 & 255) / 255, blue: Double(hex & 255) / 255)
  }
  public static let page = Color(hex: 0xF5F5F7)  // --bg
  public static let ink = Color(hex: 0x1D1D1F)  // --text
  public static let ink2 = Color(hex: 0x58585D)  // --text-3
  public static let action = Color(hex: 0x0066CC)  // --active-fill, --link
  public static let newDot = Color(hex: 0x007AFF)  // --active
  public static let said = Color(hex: 0xE8F1FF)  // --said
  public static let missing = Color(hex: 0xC62828)
  public static let handedIn = Color(hex: 0x0E7490)  // .sp-band-sent
  public static let revise = Color(hex: 0x7E22CE)  // .sp-band-revise
  public static let hairline = Color.black.opacity(0.12)
  public static let quietMark = Color.black.opacity(0.4)
}

/// A level's colours, 1 to 4: its words, its outline and its tint. 0 is no level.
public struct LevelLook: Equatable {
  public let text: Color, line: Color, tint: Color

  public init(_ level: Int) {
    switch level {
    case 1: (text, line, tint) = (Color(hex: 0x991B1B), Color(hex: 0xD32F2F), Color(hex: 0xFEF1F1))
    case 2: (text, line, tint) = (Color(hex: 0x92400E), Color(hex: 0xC07A00), Color(hex: 0xFFF7E8))
    case 3: (text, line, tint) = (Color(hex: 0x166534), Color(hex: 0x2E7D32), Color(hex: 0xEEF7EF))
    case 4: (text, line, tint) = (Color(hex: 0x1E40AF), Color(hex: 0x1565C0), Color(hex: 0xEDF4FE))
    default: (text, line, tint) = (.ink, .hairline, .white)
    }
  }
  public init(_ level: Double?) { self.init(Int((level ?? 0).rounded())) }
}
