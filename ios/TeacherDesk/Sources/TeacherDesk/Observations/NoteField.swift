import AppKit
import SwiftUI
import TeacherKit

/// Where the note is typed: Apple's own text view, so spelling, dictation and every keyboard work in it. Return adds the
/// note, and Shift and Return start a line.
struct NoteField: NSViewRepresentable {
  let note: Observing
  let text: NoteText
  /// Escape, with nothing offered.
  let close: () -> Void

  func makeNSView(context: Context) -> NSScrollView {
    text.string = note.draft.text
    text.setSelectedRange(NSRange(location: note.caret, length: 0))
    text.delegate = context.coordinator
    text.setAccessibilityLabel(Rules.ObservationsLabels.note)
    let scroll = NSScrollView()
    (scroll.documentView, scroll.drawsBackground, scroll.hasVerticalScroller) = (text, false, true)
    return scroll
  }

  /// Shows what the rules made of the words, as something Undo can take back.
  func updateNSView(_ scroll: NSScrollView, context: Context) {
    let (now, all) = (note.draft.text, NSRange(location: 0, length: text.string.utf16.count))
    guard text.string != now, !text.hasMarkedText(), text.shouldChangeText(in: all, replacementString: now) else {
      return
    }
    text.replaceCharacters(in: all, with: now)
    text.setSelectedRange(NSRange(location: note.caret, length: 0))
  }

  func makeCoordinator() -> Typing { Typing(note: note, close: close) }

  final class Typing: NSObject, NSTextViewDelegate {
    let note: Observing
    let close: () -> Void

    init(note: Observing, close: @escaping () -> Void) { (self.note, self.close) = (note, close) }

    func textDidChange(_ news: Notification) {
      guard let text = news.object as? NoteText else { return }
      let isPlain = text.hasMarkedText() || text.undoManager?.isUndoing == true || text.undoManager?.isRedoing == true
      note.typed(text.string, caret: text.selectedRange().location, isPlain: isPlain)
    }

    func textDidEndEditing(_ news: Notification) { note.closeOffers() }

    func textView(_ text: NSTextView, doCommandBy command: Selector) -> Bool {
      switch command {
      case #selector(NSResponder.insertNewline): note.pressed { [note] in await note.add() }
      case #selector(NSResponder.insertTab): note.pressed { text.window?.selectNextKeyView(nil) }
      case #selector(NSResponder.insertBacktab): text.window?.selectPreviousKeyView(nil)
      case #selector(NSResponder.moveDown) where note.offers != nil: note.step(1)
      case #selector(NSResponder.moveUp) where note.offers != nil: note.step(-1)
      case #selector(NSResponder.cancelOperation), #selector(NSStandardKeyBindingResponding.complete):
        if note.offers == nil { close() } else { note.closeOffers() }
      default: return false
      }
      return true
    }
  }
}

final class NoteText: NSTextView {
  /// It has the keyboard as it opens.
  var takesKeyboard = true

  convenience init() {
    self.init(frame: .zero)
    (isRichText, allowsUndo, drawsBackground) = (false, true, false)
    font = .systemFont(ofSize: Look.textMd)
    textContainerInset = NSSize(width: 4, height: 8)
    (isVerticallyResizable, autoresizingMask) = (true, .width)
  }

  /// The app can still be told to quit with it open: the note is kept.
  override func viewDidMoveToWindow() {
    super.viewDidMoveToWindow()
    window?.preventsApplicationTerminationWhenModal = false
    guard takesKeyboard else { return }
    DispatchQueue.main.async { [self] in window?.makeFirstResponder(self) }
  }

  override func keyDown(with event: NSEvent) {
    guard event.charactersIgnoringModifiers == "\r", event.modifierFlags.contains(.shift), !hasMarkedText() else {
      return super.keyDown(with: event)
    }
    insertNewlineIgnoringFieldEditor(nil)
  }
}
