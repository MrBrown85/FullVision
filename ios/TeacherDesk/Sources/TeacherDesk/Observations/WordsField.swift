import AppKit
import SwiftUI

/// A box of words that is as tall as they are, between two heights: Apple's own text view, so spelling, dictation and every
/// keyboard work in it. Where `done` is given Return does that, and Shift and Return start a line.
struct WordsField: NSViewRepresentable {
  @Binding var text: String
  let name: String
  var least: CGFloat = 84
  var most: CGFloat = 280
  /// It has the keyboard as it opens.
  var isFirst = true
  /// Goes up to give it the keyboard.
  var turns = 0
  var done: (() -> Void)?
  var cancel: (() -> Void)?

  func makeNSView(context: Context) -> NSScrollView {
    let box = NoteText()
    box.takesKeyboard = isFirst
    box.string = text
    box.setSelectedRange(NSRange(location: text.utf16.count, length: 0))
    box.delegate = context.coordinator
    box.setAccessibilityLabel(name)
    context.coordinator.turns = turns
    let scroll = NSScrollView()
    (scroll.documentView, scroll.drawsBackground, scroll.hasVerticalScroller) = (box, false, true)
    return scroll
  }

  func updateNSView(_ scroll: NSScrollView, context: Context) {
    guard let box = scroll.documentView as? NoteText else { return }
    context.coordinator.field = self
    box.isEditable = context.environment.isEnabled
    if box.string != text, !box.hasMarkedText() { box.string = text }
    if context.coordinator.turns != turns {
      context.coordinator.turns = turns
      DispatchQueue.main.async { box.window?.makeFirstResponder(box) }
    }
  }

  func sizeThatFits(_ proposal: ProposedViewSize, nsView scroll: NSScrollView, context: Context) -> CGSize? {
    guard let width = proposal.width, width.isFinite, width > 40, let box = scroll.documentView as? NoteText,
      let font = box.font
    else { return nil }
    let inset = box.textContainerInset
    let across = width - 2 * inset.width - 2 * (box.textContainer?.lineFragmentPadding ?? 0)
    // A line that is only begun counts.
    let tall = (text + " ").boundingRect(
      with: CGSize(width: across, height: .greatestFiniteMagnitude), options: .usesLineFragmentOrigin,
      attributes: [.font: font]
    ).height
    return CGSize(width: width, height: min(most, max(least, tall.rounded(.up) + 2 * inset.height)))
  }

  func makeCoordinator() -> Typing { Typing(self) }

  final class Typing: NSObject, NSTextViewDelegate {
    var field: WordsField
    var turns = 0

    init(_ field: WordsField) { self.field = field }

    func textDidChange(_ news: Notification) {
      if let box = news.object as? NSTextView { field.text = box.string }
    }

    func textView(_ box: NSTextView, doCommandBy command: Selector) -> Bool {
      switch command {
      case #selector(NSResponder.insertNewline):
        guard let done = field.done else { return false }
        done()
      case #selector(NSResponder.cancelOperation):
        guard let cancel = field.cancel else { return false }
        cancel()
      case #selector(NSResponder.insertTab): box.window?.selectNextKeyView(nil)
      case #selector(NSResponder.insertBacktab): box.window?.selectPreviousKeyView(nil)
      default: return false
      }
      return true
    }
  }
}

/// The edge round a box of words, and what it asks for while it is empty.
struct WordsEdge: ViewModifier {
  let isEmpty: Bool
  let asks: String
  var isWrong = false

  func body(content: Content) -> some View {
    let shape = RoundedRectangle(cornerRadius: Look.radiusSm)
    content
      .background(alignment: .topLeading) {
        if isEmpty {
          Text(asks)
            .font(.system(size: Look.textMd))
            .foregroundStyle(Look.text3)
            .padding(.horizontal, 9)
            .padding(.vertical, Look.space2)
            .accessibilityHidden(true)
        }
      }
      .background(Look.surface, in: shape)
      .overlay { shape.strokeBorder(isWrong ? Look.danger : Look.border) }
  }
}
