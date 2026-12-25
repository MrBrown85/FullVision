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
      return FileManager.default.fileExists(atPath: file.path) ? file.standardizedFileURL : nil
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
}

/// These stand in front of SwiftUI's own of the same name, so every page's words are in the house typeface.
extension Font {
  static func system(size: CGFloat, weight: Font.Weight? = nil, design: Font.Design? = nil) -> Font {
    guard design != .monospaced else {
      return Font(NSFont.monospacedSystemFont(ofSize: size, weight: weight == .bold ? .bold : .regular) as CTFont)
    }
    return Typeface.font(size, weight ?? .regular)
  }

  static var body: Font { Typeface.font(13, .regular) }
  static var callout: Font { Typeface.font(12, .regular) }
  static var headline: Font { Typeface.font(13, .bold) }
}
