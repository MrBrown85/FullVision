import CoreText
import SwiftUI

/// The pages are set in Inter, from the web's own file (shared/fonts.css). The menu bar, the window's title and the
/// system's boxes keep the system's font. `isInter` is the one line that puts the pages back in it.
enum Typeface {
  static let isInter = isRegistered

  /// Told to macOS once, for this app only, the first time a font is asked for. False where macOS can't read the file.
  private static let isRegistered: Bool = {
    let names = ["InterVariable-4.1", "InterVariable-Italic-4.1"]
    let files = names.compactMap { Bundle.main.url(forResource: $0, withExtension: "woff2") ?? fromSource($0) }
    let read = files.map { CTFontManagerRegisterFontsForURL($0 as CFURL, .process, nil) }
    return read.first == true
  }()

  /// The tests have no app round them.
  private static func fromSource(_ name: String) -> URL? {
    #if DEBUG
      let file = URL(filePath: #filePath).appending(path: "../../../../../../assets/fonts/\(name).woff2")
        .standardizedFileURL
      return FileManager.default.fileExists(atPath: file.path) ? file : nil
    #else
      return nil
    #endif
  }

  fileprivate static func font(_ size: CGFloat, _ weight: Font.Weight) -> Font {
    .custom(isInter ? "Inter Variable" : ".AppleSystemUIFont", fixedSize: size).weight(weight)
  }

  /// Reads it off the main thread as the app starts, so the first window waits for as little of it as it can.
  static func start() { Task.detached(priority: .userInitiated) { _ = isInter } }

  /// The same for what AppKit draws: the grid, a student's writing.
  static func drawn(_ size: CGFloat, _ weight: NSFont.Weight = .regular) -> NSFont {
    let system = NSFont.systemFont(ofSize: size, weight: weight)
    guard isInter else { return system }
    let names: [NSFont.Weight: String] = [.medium: "-Medium", .semibold: "-SemiBold", .bold: "-Bold"]
    return NSFont(name: "InterVariable" + (names[weight] ?? ""), size: size) ?? system
  }

  /// Its figures all as wide as each other, for a date being typed.
  static func figures(_ size: CGFloat) -> NSFont {
    let even: [NSFontDescriptor.FeatureKey: Int] = [
      .typeIdentifier: kNumberSpacingType, .selectorIdentifier: kMonospacedNumbersSelector,
    ]
    let font = drawn(size)
    return NSFont(descriptor: font.fontDescriptor.addingAttributes([.featureSettings: [even]]), size: size) ?? font
  }
}

/// What a page writes in `.font(…)`, in SwiftUI's own words: `.font(.system(size: Look.textSm, weight: .semibold))`. It is
/// drawn in the house typeface, or in the Mac's own on the page that keeps it (`keepsMacLook`).
struct Lettering {
  fileprivate var house: Font
  fileprivate var mac: Font

  static func system(size: CGFloat, weight: Font.Weight? = nil, design: Font.Design? = nil) -> Lettering {
    let mac = Font.system(size: size, weight: weight, design: design)
    return Lettering(house: design == .monospaced ? mac : Typeface.font(size, weight ?? .regular), mac: mac)
  }

  static var body: Lettering { Lettering(house: Typeface.font(13, .regular), mac: .body) }
  static var callout: Lettering { Lettering(house: Typeface.font(12, .regular), mac: .callout) }
  static var headline: Lettering { Lettering(house: Typeface.font(13, .bold), mac: .headline) }

  func monospacedDigit() -> Lettering { Lettering(house: house.monospacedDigit(), mac: mac.monospacedDigit()) }
}

extension View {
  /// Chosen over SwiftUI's own, whose font is an optional one.
  func font(_ lettering: Lettering) -> some View { modifier(Lettered(lettering: lettering)) }
}

private struct Lettered: ViewModifier {
  let lettering: Lettering
  @Environment(\.keepsMacLook) private var keepsMacLook

  func body(content: Content) -> some View {
    content.environment(\.font, keepsMacLook ? lettering.mac : lettering.house)
  }
}
