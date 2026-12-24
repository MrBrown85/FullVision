import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Typing in a page's boxes and pressing its keys, as a teacher's hands do.
extension PageInWindow {
  func box(_ name: String) -> NSTextField? {
    spoken.window.contentView?.all(NSTextField.self).first { $0.accessibilityLabel() == name }
  }
  func isIn(_ name: String) -> Bool { box(name)?.currentEditor() != nil }

  /// Types in the box, over what is there.
  func type(_ words: String, in name: String) {
    if !isIn(name) { spoken.window.makeFirstResponder(box(name)) }
    let editor = box(name)?.currentEditor() as? NSTextView
    #expect(editor != nil, "\(name) takes no keyboard")
    editor?.insertText(
      words, replacementRange: NSRange(location: 0, length: ((editor?.string ?? "") as NSString).length))
  }

  /// A key, as the app hands it to the window it is for: one that isn't in front gets none from the app itself.
  func key(_ letters: String, _ code: UInt16, _ held: NSEvent.ModifierFlags = []) throws {
    spoken.window.sendEvent(
      try #require(
        NSEvent.keyEvent(
          with: .keyDown, location: .zero, modifierFlags: held, timestamp: ProcessInfo.processInfo.systemUptime,
          windowNumber: spoken.window.windowNumber, context: nil, characters: letters,
          charactersIgnoringModifiers: letters, isARepeat: false, keyCode: code)))
  }
}
