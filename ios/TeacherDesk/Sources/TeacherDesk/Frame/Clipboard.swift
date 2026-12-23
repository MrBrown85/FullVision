import AppKit

/// The Mac's clipboard.
@MainActor
enum Clipboard {
  /// Puts words on it, in place of what was there. Answers whether they got there.
  static func put(_ words: String) -> Bool {
    let board = NSPasteboard.general
    board.clearContents()
    return board.setString(words, forType: .string)
  }
}
