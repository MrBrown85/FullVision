import AppKit
import SwiftUI

extension Look {
  /// A colour the door gives as the web writes one: "#2e7d32", "hsl(160, 60%, 93%)", "rgb(46, 125, 50)", or one of the
  /// house colours by name, "var(--text-2)", or one mixed into another, "color-mix(in srgb, #e67700 65%, var(--text))".
  /// Nil for '' and for anything else.
  static func given(_ css: String) -> NSColor? {
    let text = css.trimmingCharacters(in: .whitespaces).lowercased()
    if text.hasPrefix("#") { return hex(String(text.dropFirst())) }
    if text.hasPrefix("var(--") { return named[String(text.dropFirst(6).dropLast())].map { NSColor($0) } }
    if text.hasPrefix("color-mix("), let mix = text.wholeMatch(of: /color-mix\(in srgb, (.+) (\d+)%, (.+)\)/) {
      guard let one = given(String(mix.1)), let other = given(String(mix.3)), let share = Double(mix.2) else {
        return nil
      }
      return mixed(one, share / 100, other)
    }
    guard let open = text.firstIndex(of: "("), text.hasSuffix(")") else { return nil }
    let parts = text[text.index(after: open)...].dropLast()
      .split { $0 == "," || $0 == " " || $0 == "/" }
      .compactMap { Double($0.trimmingCharacters(in: CharacterSet(charactersIn: "%deg"))) }
    guard parts.count >= 3 else { return nil }
    let strength = parts.count > 3 ? parts[3] : 1
    switch text[..<open] {
    case "rgb", "rgba":
      return NSColor(srgbRed: parts[0] / 255, green: parts[1] / 255, blue: parts[2] / 255, alpha: strength)
    case "hsl", "hsla":
      return hsl(parts[0], parts[1] / 100, parts[2] / 100, strength)
    default:
      return nil
    }
  }

  /// The house colours the door names.
  private static let named: [String: Color] = [
    "text": text, "text-2": text2, "text-3": text3, "surface": surface, "surface-2": surface2, "border": border,
    "active": active, "score-2": score2, "score-3": score3, "score-4": score4, "obs-note": obsNote,
  ]

  /// Worked out as it is drawn, since a house colour is another by night.
  private static func mixed(_ one: NSColor, _ share: Double, _ other: NSColor) -> NSColor {
    NSColor(name: nil) { look in
      var mix = other
      look.performAsCurrentDrawingAppearance {
        guard let one = one.usingColorSpace(.sRGB), let other = other.usingColorSpace(.sRGB) else { return }
        func part(_ of: KeyPath<NSColor, CGFloat>) -> CGFloat {
          one[keyPath: of] * share + other[keyPath: of] * (1 - share)
        }
        mix = NSColor(
          srgbRed: part(\.redComponent), green: part(\.greenComponent), blue: part(\.blueComponent), alpha: 1)
      }
      return mix
    }
  }

  private static func hex(_ digits: String) -> NSColor? {
    let six = digits.count == 3 ? digits.map { "\($0)\($0)" }.joined() : digits
    guard six.count == 6, let value = UInt32(six, radix: 16) else { return nil }
    return NSColor(
      srgbRed: Double(value >> 16 & 255) / 255, green: Double(value >> 8 & 255) / 255,
      blue: Double(value & 255) / 255, alpha: 1)
  }

  /// A hue in degrees, with how strong and how light it is, as CSS works it out.
  private static func hsl(_ hue: Double, _ strong: Double, _ light: Double, _ strength: Double) -> NSColor {
    let spread = strong * min(light, 1 - light)
    func part(_ at: Double) -> Double {
      let turn = (at + hue / 30).truncatingRemainder(dividingBy: 12)
      return light - spread * max(-1, min(turn - 3, 9 - turn, 1))
    }
    return NSColor(srgbRed: part(0), green: part(8), blue: part(4), alpha: strength)
  }
}
