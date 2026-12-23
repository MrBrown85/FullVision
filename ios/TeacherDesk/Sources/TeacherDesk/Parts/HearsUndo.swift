import SwiftUI

/// Undo and Redo in a box being typed in. AppKit puts the words back on screen and tells no one, so the box's owner still
/// has the words that are gone, and would save them. This tells it, as typing does, for every box while the view is up.
struct HearsUndo: ViewModifier {
  #if os(macOS)
  private static let undone = NotificationCenter.default.publisher(for: .NSUndoManagerDidUndoChange)
    .merge(with: NotificationCenter.default.publisher(for: .NSUndoManagerDidRedoChange))

  func body(content: Content) -> some View {
    content.onReceive(Self.undone) { notice in
      let editors = NSApp.windows.compactMap { $0.firstResponder as? NSTextView }.filter(\.isFieldEditor)
      editors.first { $0.undoManager === notice.object as AnyObject }?.didChangeText()
    }
  }
  #else
  func body(content: Content) -> some View { content }
  #endif
}
