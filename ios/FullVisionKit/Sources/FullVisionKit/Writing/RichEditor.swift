import SwiftUI
import UIKit

/// Write It Here as a word processor, built from Apple's own parts (Colin, Dec 19): a UITextView with its Bold, Italic
/// and Underline and its Format menu, Apple's formatting panel (Title, Heading, Body; bold, italic, underline; bulleted
/// and numbered lists, in and out), TextKit's own list markers, and a bar over the keyboard like Notes'. Tables, which
/// Apple's text view has no editor for, open in TableEditor. The writing goes back as the web page's document
/// (RichText), so a draft moves between the app and the web page with nothing lost.
public struct RichEditor: UIViewRepresentable {
  let draft: any WritingDraft
  let readOnly: Bool

  /// `readOnly`: the writing is shown and selected, not changed, and there is no bar over the keyboard.
  public init(draft: any WritingDraft, readOnly: Bool = false) { (self.draft, self.readOnly) = (draft, readOnly) }

  public func makeCoordinator() -> Editing { Editing(draft) }

  public func makeUIView(context: Context) -> UITextView {
    let view = UITextView(usingTextLayoutManager: true)
    view.delegate = context.coordinator
    view.allowsEditingTextAttributes = true
    view.textFormattingConfiguration = Editing.panel
    // Students' own words: Apple's Writing Tools would rewrite them.
    view.writingToolsBehavior = .none
    view.backgroundColor = .white
    view.textContainerInset = UIEdgeInsets(top: 16, left: 12, bottom: 32, right: 12)
    view.alwaysBounceVertical = true
    view.keyboardDismissMode = .interactive
    view.accessibilityLabel = "Your Writing"
    view.isEditable = !readOnly
    if !readOnly { view.inputAccessoryView = context.coordinator.bar(for: view) }
    context.coordinator.view = view
    return view
  }

  public func updateUIView(_ view: UITextView, context: Context) {
    context.coordinator.load(draft)
  }
}

/// The writing an editor shows and changes: the students' app's draft, or whatever the teacher's app reads.
@MainActor
public protocol WritingDraft: AnyObject {
  /// Goes up each time the writing is put on the screen from elsewhere.
  var shown: Int { get }
  var body: WritingBody { get }
  /// What the editor changed.
  func edit(_ body: WritingBody)
}

/// The text view's delegate, and what the bar, the panel and the table editor do to the writing.
@MainActor
public final class Editing: NSObject, UITextViewDelegate, UITextFormattingViewController.Delegate {
  weak var view: UITextView?
  private let draft: any WritingDraft
  private var shown = -1
  private var afterReturn: [NSAttributedString.Key: Any]?

  public init(_ draft: any WritingDraft) { self.draft = draft }

  static var panel: UITextFormattingViewController.Configuration {
    let panel = UITextFormattingViewController.Configuration(groups: [
      .group([.component(.formattingStyles, .automatic)]),
      .group([.component(.fontAttributes, .automatic)]),
      .group([.component(.listStyles, .automatic), .component(.textIndentation, .automatic)]),
    ])
    panel.formattingStyles = RichText.styles
    return panel
  }

  var width: CGFloat {
    guard let view else { return 320 }
    let inner = view.bounds.width > 0 ? view.bounds.width : view.window?.bounds.width ?? 390
    return inner - view.textContainerInset.left - view.textContainerInset.right - 2
      * view.textContainer.lineFragmentPadding
  }

  func load(_ draft: any WritingDraft) {
    guard let view, draft.shown != shown else { return }
    if shown < 0 { Task { @MainActor in view.becomeFirstResponder() } }
    shown = draft.shown
    view.attributedText = RichText.string(draft.body, width: width)
    view.typingAttributes = RichText.base("p")
  }

  func changed() {
    guard let view else { return }
    draft.edit(RichText.body(view.attributedText))
  }

  // MARK: Typing

  public func textViewDidChange(_ view: UITextView) {
    if let next = afterReturn { view.typingAttributes = next }
    afterReturn = nil
    changed()
  }

  /// Return after a heading goes back to Body, and Return on an empty list item ends the list, as in Notes and Pages.
  public func textView(_ view: UITextView, shouldChangeTextIn range: NSRange, replacementText text: String) -> Bool {
    guard text == "\n" else { return true }
    let paragraph = (view.textStorage.string as NSString).paragraphRange(for: range)
    let look =
      paragraph.length > 0
      ? view.textStorage.attributes(at: paragraph.location, effectiveRange: nil) : view.typingAttributes
    let lists = (look[.paragraphStyle] as? NSParagraphStyle)?.textLists ?? []
    let words = (view.textStorage.string as NSString).substring(with: paragraph).trimmingCharacters(in: .newlines)
    if !lists.isEmpty, words.isEmpty {
      paragraphs { piece, range in
        piece.addAttribute(.paragraphStyle, value: RichText.base("p")[.paragraphStyle]!, range: range)
      }
      return false
    }
    if lists.isEmpty, RichText.kind(look[.font] as? UIFont) != "p" { afterReturn = RichText.base("p") }
    return true
  }

  /// Edit Table in the menu when a table is selected.
  public func textView(_ view: UITextView, editMenuForTextIn range: NSRange, suggestedActions: [UIMenuElement])
    -> UIMenu?
  {
    guard table(at: range.location) != nil else { return nil }
    let edit = UIAction(title: "Edit Table", image: UIImage(systemName: "tablecells")) { [weak self] _ in
      self?.tableTapped()
    }
    return UIMenu(children: [edit] + suggestedActions)
  }

  // MARK: The bar over the keyboard

  func bar(for view: UITextView) -> UIToolbar {
    let bar = UIToolbar(frame: CGRect(x: 0, y: 0, width: 390, height: 44))
    let format = UIBarButtonItem(
      image: UIImage(systemName: "textformat"), primaryAction: UIAction { [weak self] _ in self?.showPanel() })
    format.accessibilityLabel = "Format"
    let lists = UIBarButtonItem(image: UIImage(systemName: "list.bullet"), menu: listMenu)
    lists.accessibilityLabel = "Lists"
    let table = UIBarButtonItem(
      image: UIImage(systemName: "tablecells"), primaryAction: UIAction { [weak self] _ in self?.tableTapped() })
    table.accessibilityLabel = "Table"
    let done = UIBarButtonItem(
      image: UIImage(systemName: "keyboard.chevron.compact.down"),
      primaryAction: UIAction { [weak view] _ in view?.resignFirstResponder() })
    done.accessibilityLabel = "Hide Keyboard"
    bar.items = [
      format, .fixedSpace(8), lists, .fixedSpace(8), marksItem, .fixedSpace(8), symbolsItem, .fixedSpace(8), table,
      .flexibleSpace(), done,
    ]
    bar.sizeToFit()
    return bar
  }

  private var listMenu: UIMenu {
    UIMenu(children: [
      UIAction(title: "Bulleted List", image: UIImage(systemName: "list.bullet")) { [weak self] _ in self?.list(.disc)
      },
      UIAction(title: "Numbered List", image: UIImage(systemName: "list.number")) { [weak self] _ in
        self?.list(.numbered)
      },
      UIMenu(
        options: .displayInline,
        children: [
          UIAction(title: "Indent", image: UIImage(systemName: "increase.indent")) { [weak self] _ in self?.indent(1) },
          UIAction(title: "Outdent", image: UIImage(systemName: "decrease.indent")) { [weak self] _ in self?.indent(-1)
          },
          UIAction(title: "No List", image: UIImage(systemName: "text.alignleft")) { [weak self] _ in self?.list(nil) },
        ]),
    ])
  }

  // MARK: Apple's formatting panel

  private func showPanel() {
    guard let view, let host = view.window?.rootViewController?.topmost else { return }
    let panel = UITextFormattingViewController(configuration: Self.panel)
    panel.delegate = self
    panel.formattingDescriptor = descriptor(view)
    panel.sheetPresentationController?.detents = [.medium()]
    panel.sheetPresentationController?.prefersGrabberVisible = true
    host.present(panel, animated: true)
  }

  private func descriptor(_ view: UITextView) -> UITextFormattingViewController.FormattingDescriptor {
    var found =
      view.selectedRange.length > 0
      ? UITextFormattingViewController.FormattingDescriptor(string: view.attributedText, range: view.selectedRange)
      : UITextFormattingViewController.FormattingDescriptor(attributes: caretLook(view))
    let look = caretLook(view)
    let lists = (look[.paragraphStyle] as? NSParagraphStyle)?.textLists ?? []
    found.formattingStyleKey = lists.isEmpty ? RichText.kind(look[.font] as? UIFont) : "p"
    return found
  }

  private func caretLook(_ view: UITextView) -> [NSAttributedString.Key: Any] {
    let at = view.selectedRange.location
    guard view.textStorage.length > 0, view.selectedRange.length == 0, at > 0 else { return view.typingAttributes }
    return view.textStorage.attributes(at: min(at, view.textStorage.length) - 1, effectiveRange: nil)
  }

  public func textFormattingViewController(
    _ panel: UITextFormattingViewController, didChangeValue change: UITextFormattingViewController.ChangeValue
  ) {
    guard let view else { return }
    switch change {
    case .bold: view.toggleBoldface(nil)
    case .italic: view.toggleItalics(nil)
    case .underline: view.toggleUnderline(nil)
    case .formattingStyle(let key): style(key)
    case .textList(let kind): list(kind.map { $0 == .decimal ? .numbered : .disc })
    case .increaseIndentation: indent(1)
    case .decreaseIndentation: indent(-1)
    default: break
    }
    changed()
    panel.formattingDescriptor = descriptor(view)
  }

  // MARK: Paragraphs

  /// Changes each paragraph the selection touches, as one step Undo takes back. With nothing to change (an empty last
  /// line), it changes what the next typing looks like.
  private func paragraphs(_ change: (NSMutableAttributedString, NSRange) -> Void) {
    guard let view else { return }
    let range = (view.textStorage.string as NSString).paragraphRange(for: view.selectedRange)
    guard range.length > 0 else {
      let next = NSMutableAttributedString(string: " ", attributes: view.typingAttributes)
      change(next, NSRange(location: 0, length: 1))
      view.typingAttributes = next.attributes(at: 0, effectiveRange: nil)
      return
    }
    let piece = NSMutableAttributedString(attributedString: view.textStorage.attributedSubstring(from: range))
    var lines: [NSRange] = []
    (piece.string as NSString).enumerateSubstrings(
      in: NSRange(location: 0, length: piece.length), options: [.byParagraphs, .substringNotRequired]
    ) { _, _, whole, _ in lines.append(whole) }
    for line in lines { change(piece, line) }
    replace(range, with: piece)
    if view.selectedRange.length == 0, piece.length > 0 {
      view.typingAttributes = piece.attributes(
        at: max(0, view.selectedRange.location - range.location - 1), effectiveRange: nil)
    }
  }

  /// Puts `new` where `range` is, and tells Undo how to put the old back.
  func replace(_ range: NSRange, with new: NSAttributedString, select: NSRange? = nil) {
    guard let view else { return }
    let old = view.textStorage.attributedSubstring(from: range)
    let selection = view.selectedRange
    view.textStorage.replaceCharacters(in: range, with: new)
    view.undoManager?.registerUndo(withTarget: self) { editing in
      MainActor.assumeIsolated {
        editing.replace(NSRange(location: range.location, length: new.length), with: old, select: selection)
      }
    }
    view.selectedRange = select ?? NSRange(location: min(selection.location, view.textStorage.length), length: 0)
    changed()
  }

  private func style(_ key: String) {
    paragraphs { piece, range in
      piece.enumerateAttribute(.font, in: range) { font, part, _ in
        let had = (font as? UIFont)?.fontDescriptor.symbolicTraits ?? []
        var keep = had.intersection(.traitItalic)
        if key == "p" { keep.formUnion(had.intersection(.traitBold)) }
        let plain = RichText.font(key)
        let next = plain.fontDescriptor.withSymbolicTraits(plain.fontDescriptor.symbolicTraits.union(keep))
        piece.addAttribute(
          .font, value: next.map { UIFont(descriptor: $0, size: plain.pointSize) } ?? plain, range: part)
      }
      piece.addAttribute(.paragraphStyle, value: RichText.base(key)[.paragraphStyle]!, range: range)
    }
  }

  private func list(_ format: NSTextList.MarkerFormat?) {
    let shared = format.map { NSTextList(markerFormat: $0, options: 0) }
    paragraphs { piece, range in
      let had = piece.attribute(.paragraphStyle, at: range.location, effectiveRange: nil) as? NSParagraphStyle
      let level = max(1, had?.textLists.count ?? 1)
      var lists = shared.map { [$0] } ?? []
      if let format, level > 1 { lists += (1..<level).map { _ in NSTextList(markerFormat: format, options: 0) } }
      piece.addAttribute(.paragraphStyle, value: RichText.base("p", lists: lists)[.paragraphStyle]!, range: range)
      piece.addAttribute(.font, value: RichText.font("p"), range: range)
    }
  }

  /// In or out one level, four at most; only a list moves.
  private func indent(_ by: Int) {
    paragraphs { piece, range in
      guard let had = piece.attribute(.paragraphStyle, at: range.location, effectiveRange: nil) as? NSParagraphStyle,
        let last = had.textLists.last
      else { return }
      var lists = had.textLists
      if by > 0, lists.count < 4 { lists.append(NSTextList(markerFormat: last.markerFormat, options: 0)) }
      if by < 0, lists.count > 1 { lists.removeLast() }
      piece.addAttribute(.paragraphStyle, value: RichText.base("p", lists: lists)[.paragraphStyle]!, range: range)
    }
  }
}

extension UIViewController {
  /// What is showing on top, to present over it.
  var topmost: UIViewController { presentedViewController?.topmost ?? self }
}
