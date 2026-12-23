import SwiftUI

/// The clipboard.
@MainActor
enum Clipboard {
  /// Puts words on it, in place of what was there. Answers whether they got there.
  static func put(_ words: String) -> Bool {
    #if os(macOS)
      let board = NSPasteboard.general
      board.clearContents()
      return board.setString(words, forType: .string)
    #else
      UIPasteboard.general.string = words
      return true
    #endif
  }
}
