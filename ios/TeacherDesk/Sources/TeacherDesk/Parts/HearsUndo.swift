import AppKit
import SwiftUI

/// Undo and Redo in a box being typed in. AppKit puts the words back on screen and tells no one, so the box's owner still
/// has the words that are gone, and would save them. This tells it, as typing does, for every box while the view is up.
struct HearsUndo: ViewModifier {
  private static let undone = NotificationCenter.default.publisher(for: .NSUndoManagerDidUndoChange)
    .merge(with: NotificationCenter.default.publisher(for: .NSUndoManagerDidRedoChange))

  func body(content: Content) -> some View {
    content.onReceive(Self.undone) { notice in
      let editors = NSApp.windows.compactMap { $0.firstResponder as? NSTextView }.filter(\.isFieldEditor)
      editors.first { $0.undoManager === notice.object as AnyObject }?.didChangeText()
    }
  }
}

/// A page's own Undo, which takes back what was last done there. ⌘Z and Edit > Undo are a box's while it is typed in, with
/// nothing left to undo in it too: the page would answer first otherwise, and take back a mark in place of the words. What
/// is done on the page after that is the page's again, though a button leaves the keyboard in the box, as none does on the
/// web.
struct TakesUndo<Done: Hashable>: ViewModifier {
  /// The last thing done here that can be taken back.
  let last: Done?
  /// Nil when there is none.
  let undo: (() -> Void)?
  @State private var typing = Typing()

  func body(content: Content) -> some View {
    content
      .background(WindowFound { typing.watch($0) })
      .onReceive(Typing.changed) { typing.typed(in: $0.object) }
      .onChange(of: last, initial: true) { if let last { typing.did(last) } }
      .onCommand(Selector(("undo:")), perform: isOffered ? { act() } : nil)
  }

  private var isOffered: Bool { typing.isIn && !typing.isLeft ? typing.canUndo : undo != nil }

  private func act() {
    guard let box = typing.box, !typing.isLeft else {
      undo?()
      return
    }
    if box.undoManager?.canUndo == true { box.undoManager?.undo() }
  }
}

/// The box in a window that has the keyboard, and whether it has something to undo.
@MainActor @Observable
final class Typing {
  private(set) var isIn = false
  private(set) var canUndo = false
  /// Something has been done on the page since the keyboard came to the box, or a letter to its words.
  private(set) var isLeft = false
  @ObservationIgnored private var done: Set<AnyHashable> = []
  @ObservationIgnored private weak var window: NSWindow?
  @ObservationIgnored private var watching: NSKeyValueObservation?

  static let changed = NotificationCenter.default.publisher(for: NSText.didChangeNotification)

  var box: NSTextView? { (window?.firstResponder as? NSTextView).flatMap { $0.isEditable ? $0 : nil } }

  func watch(_ window: NSWindow?) {
    self.window = window
    watching = window?.observe(\.firstResponder) { [weak self] _, _ in
      MainActor.assumeIsolated { self?.look() }
    }
    look()
  }

  func typed(in text: Any?) { if let box, box === text as AnyObject { look() } }

  /// One that is the last again, now that a later one is taken back or over, is nothing new.
  func did(_ last: some Hashable) { if done.insert(last).inserted, isIn { isLeft = true } }

  private func look() {
    let box = box
    (isIn, isLeft) = (box != nil, false)
    canUndo = box?.undoManager?.canUndo == true
  }
}
