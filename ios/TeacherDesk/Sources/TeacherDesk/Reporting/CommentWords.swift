import AppKit
import SwiftUI
import TeacherKit

/// The comment, to read as its sentences or to type in: Apple's own text view, so a click types at that spot, and
/// spelling, dictation and Undo work in it (features/reporting/web/CommentText.tsx).
struct CommentWords: NSViewRepresentable {
  let writing: Rules.WritingShown
  let model: WriteCommentsModel
  let lit: String
  let picked: Rules.BoxKey?

  func makeNSView(context: Context) -> CommentTextView {
    let text = CommentTextView.made()
    text.delegate = context.coordinator
    text.hover = { [model] in if model.visit.lit != $0 { model.visit.lit = $0 } }
    text.begin = { [model] in model.beginTyping($0) }
    return text
  }

  func updateNSView(_ text: CommentTextView, context: Context) {
    context.coordinator.model = model
    if model.visit.typing == nil {
      if text.window?.firstResponder === text { text.window?.makeFirstResponder(nil) }
      text.show(writing, lit: lit, picked: picked)
    } else if text.window?.firstResponder !== text, !text.isTaking {
      text.take()
    }
  }

  func sizeThatFits(_ proposal: ProposedViewSize, nsView text: CommentTextView, context: Context) -> CGSize? {
    let width = proposal.width.flatMap { $0.isFinite && $0 > 0 ? $0 : nil } ?? 400
    return CGSize(width: width, height: text.height(in: width))
  }

  func makeCoordinator() -> Typing { Typing(model) }

  @MainActor
  final class Typing: NSObject, NSTextViewDelegate {
    var model: WriteCommentsModel

    /// The comment's own, not the window's: Undo anywhere else, as in Print Reports over it, never changes the comment.
    private let undoing = UndoManager()

    init(_ model: WriteCommentsModel) { self.model = model }

    func undoManager(for view: NSTextView) -> UndoManager? { undoing }

    func textDidChange(_ news: Notification) {
      guard let text = news.object as? CommentTextView else { return }
      text.invalidateIntrinsicContentSize()
      model.typed(text.string)
    }

    func textDidEndEditing(_ news: Notification) { Task { await model.endTyping(isKept: true) } }

    func textViewDidChangeSelection(_ news: Notification) {
      guard let text = news.object as? NSTextView, let typing = model.visit.typing else { return }
      let chosen = text.selectedRange()
      typing.caret = chosen.location
      guard chosen.length > 0 else {
        if typing.own != nil { typing.own = nil }
        return
      }
      let (words, rules) = (text.string, model.rules)
      Task {
        let at = try? await rules.ownSentenceAt(typing.place, text: words, from: Double(chosen.location))
        guard typing.caret == chosen.location else { return }
        typing.own = at.flatMap { $0 < 0 ? nil : $0 }
      }
    }

    func textView(_ text: NSTextView, doCommandBy command: Selector) -> Bool {
      switch command {
      case #selector(NSResponder.cancelOperation): Task { await model.endTyping(isKept: false) }
      case #selector(NSResponder.insertTab): text.window?.selectNextKeyView(nil)
      case #selector(NSResponder.insertBacktab): text.window?.selectPreviousKeyView(nil)
      default: return false
      }
      return true
    }
  }
}

final class CommentTextView: NSTextView {
  var hover: @MainActor (String) -> Void = { _ in }
  var begin: @MainActor (String) -> Void = { _ in }
  /// It has been given the keyboard, and has yet to have it.
  private(set) var isTaking = false
  private var ranges: [(range: NSRange, key: String)] = []
  private struct Drawn: Equatable {
    let writing: Rules.WritingShown
    let lit: String
    let picked: Rules.BoxKey?
  }
  private var drawn: Drawn?

  static func made() -> CommentTextView {
    let (storage, layout) = (NSTextStorage(), NSLayoutManager())
    let room = NSTextContainer(size: NSSize(width: 400, height: CGFloat.greatestFiniteMagnitude))
    storage.addLayoutManager(layout)
    layout.addTextContainer(room)
    let text = CommentTextView(frame: .zero, textContainer: room)
    (text.isRichText, text.allowsUndo, text.drawsBackground) = (false, true, false)
    (text.isVerticallyResizable, text.isContinuousSpellCheckingEnabled) = (false, true)
    (room.widthTracksTextView, room.lineFragmentPadding, text.textContainerInset) = (true, 0, .zero)
    text.typingAttributes = plain
    text.setAccessibilityLabel(Rules.ReportingLabels.typeLabel)
    text.toolTip = Rules.ReportingLabels.clickToType
    return text
  }

  /// Its lines are as far apart as the web's, 1.6 of the type.
  static let lineGap = 1.6 * Look.textLg - NSLayoutManager().defaultLineHeight(for: Typeface.drawn(Look.textLg))

  private static var plain: [NSAttributedString.Key: Any] {
    let lines = NSMutableParagraphStyle()
    lines.lineSpacing = lineGap
    return [
      .font: Typeface.drawn(Look.textLg), .foregroundColor: NSColor(Look.text), .paragraphStyle: lines,
    ]
  }

  func height(in width: CGFloat) -> CGFloat {
    guard let layoutManager, let textContainer else { return 24 }
    textContainer.size = NSSize(width: width, height: .greatestFiniteMagnitude)
    layoutManager.ensureLayout(for: textContainer)
    return max(24, ceil(layoutManager.usedRect(for: textContainer).height))
  }

  /// Each sentence lights with its line in its box, and those of the box the teacher is in have its colour.
  func show(_ writing: Rules.WritingShown, lit: String, picked: Rules.BoxKey?) {
    let now = Drawn(writing: writing, lit: lit, picked: picked)
    if drawn == now, string == Self.words(writing) { return }
    drawn = now
    let words = NSMutableAttributedString()
    ranges = []
    for one in writing.sentences {
      words.append(NSAttributedString(string: one.gap, attributes: Self.plain))
      var look = Self.plain
      let isPicked = picked == one.box
      if one.key == lit {
        look[.backgroundColor] = NSColor(Look.activeFill.opacity(0.14))
      } else if isPicked {
        look[.backgroundColor] = NSColor(one.box.colour.opacity(0.18))
      }
      if isPicked || one.isInLastReport {
        look[.underlineStyle] = NSUnderlineStyle.thick.rawValue
        look[.underlineColor] = NSColor(isPicked ? one.box.colour.opacity(0.7) : Look.amberLine)
      }
      let range = NSRange(location: words.length, length: one.text.utf16.count)
      words.append(NSAttributedString(string: one.text, attributes: look))
      ranges.append((range, one.key))
    }
    if writing.sentences.isEmpty { words.append(NSAttributedString(string: writing.words, attributes: Self.plain)) }
    let caret = selectedRange()
    textStorage?.setAttributedString(words)
    undoManager?.removeAllActions()
    setSelectedRange(NSRange(location: min(caret.location, words.length), length: 0))
    typingAttributes = Self.plain
    invalidateIntrinsicContentSize()
  }

  private static func words(_ writing: Rules.WritingShown) -> String {
    writing.sentences.isEmpty ? writing.words : writing.sentences.map { $0.gap + $0.text }.joined()
  }

  func take() {
    isTaking = true
    DispatchQueue.main.async { [self] in
      window?.makeFirstResponder(self)
      isTaking = false
    }
  }

  override func becomeFirstResponder() -> Bool {
    guard super.becomeFirstResponder() else { return false }
    // Plain while it is typed in.
    if let textStorage {
      textStorage.setAttributes(Self.plain, range: NSRange(location: 0, length: textStorage.length))
    }
    typingAttributes = Self.plain
    drawn = nil
    begin(string)
    return true
  }

  override func updateTrackingAreas() {
    super.updateTrackingAreas()
    trackingAreas.filter { $0.owner === self && $0.userInfo?["own"] != nil }.forEach(removeTrackingArea)
    addTrackingArea(
      NSTrackingArea(
        rect: .zero, options: [.mouseMoved, .mouseEnteredAndExited, .activeInKeyWindow, .inVisibleRect], owner: self,
        userInfo: ["own": true]))
  }

  override func mouseMoved(with event: NSEvent) {
    super.mouseMoved(with: event)
    let at = characterIndexForInsertion(at: convert(event.locationInWindow, from: nil))
    hover(ranges.first { NSLocationInRange(at, $0.range) }?.key ?? "")
  }

  override func mouseExited(with event: NSEvent) {
    super.mouseExited(with: event)
    hover("")
  }
}
