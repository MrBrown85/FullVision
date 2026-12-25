import AppKit

/// SwiftUI has one editor for every text box in the app, so a box that takes the keyboard takes it from any other
/// window's: a sign-in form does as it appears. While one test types, the other tests' windows leave their boxes be.
@MainActor
enum TypingTurn {
  private static weak var window: NSWindow?
  /// Another window of the test whose turn it is.
  private static weak var second: NSWindow?

  /// A sheet's window is SwiftUI's own, not a `TestWindow`, and its box takes the keyboard as it opens.
  private static let watchesSheets: Void = {
    let ways = [#selector(NSWindow.makeFirstResponder), #selector(NSWindow.makeFirstResponderInTurn)]
      .compactMap { class_getInstanceMethod(NSWindow.self, $0) }
    method_exchangeImplementations(ways[0], ways[1])
  }()

  static func take(_ own: NSWindow) async throws {
    watchesSheets
    while !isFree(for: own) { try await Task.sleep(for: .milliseconds(20)) }
    window = own
  }

  /// A test that types in two windows has one turn for both.
  static func share(with other: NSWindow) { second = other }

  static func end(_ own: NSWindow) { if window === own { (window, second) = (nil, nil) } }

  /// A sheet has the turn of the window it is over.
  static func isFree(for own: NSWindow) -> Bool {
    window == nil || window === own || second === own || own.sheetParent.map(isFree) == true
  }
}

extension NSWindow {
  /// Stands in for `makeFirstResponder`, which has this one's name from then on. Only a sheet is held back here.
  @objc fileprivate func makeFirstResponderInTurn(_ responder: NSResponder?) -> Bool {
    if responder is NSTextField, sheetParent != nil, !TypingTurn.isFree(for: self) { return false }
    return makeFirstResponderInTurn(responder)
  }
}

/// A test's window. It gives a text box the keyboard when no other test is typing.
class TestWindow: NSWindow {
  override func makeFirstResponder(_ responder: NSResponder?) -> Bool {
    if responder is NSTextField, !TypingTurn.isFree(for: self) { return false }
    return super.makeFirstResponder(responder)
  }
}
