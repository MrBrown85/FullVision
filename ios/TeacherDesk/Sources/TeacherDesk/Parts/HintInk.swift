import AppKit
import SwiftUI

/// Draws the words in an empty box in the web's `text-3`. SwiftUI gives its field plain words, which the Mac draws
/// fainter, and passes on no colour, so this is behind the box and gives the field its own. Never while it is typed in: the
/// Mac drops what Redo had, and starts a new step of Undo, each time a field is given a hint.
struct HintInk: NSViewRepresentable {
  func makeNSView(context: Context) -> Behind { Behind() }
  func updateNSView(_ view: Behind, context: Context) { view.find() }

  final class Behind: NSView {
    private weak var field: NSTextField?
    private var watch: NSKeyValueObservation?

    override func viewDidMoveToWindow() {
      super.viewDidMoveToWindow()
      find()
      // The field may come into the window after this.
      DispatchQueue.main.async { [weak self] in self?.find() }
    }

    override func setFrameSize(_ size: NSSize) {
      super.setFrameSize(size)
      if field == nil { find() }
    }

    override func hitTest(_ point: NSPoint) -> NSView? { nil }

    func find() {
      guard window != nil, bounds.width > 0 else { return }
      if let field, field.window === window { return ink(field) }
      let here = convert(bounds, to: nil)
      var above = superview
      while let one = above {
        if let found = field(in: one, at: here) {
          field = found
          // SwiftUI writes its plain words again when they change.
          watch = found.observe(\.placeholderString) { field, _ in
            MainActor.assumeIsolated { [weak self] in self?.ink(field) }
          }
          let center = NotificationCenter.default
          center.removeObserver(self, name: NSControl.textDidEndEditingNotification, object: nil)
          center.addObserver(
            self, selector: #selector(left), name: NSControl.textDidEndEditingNotification, object: found)
          return ink(found)
        }
        above = one.superview
      }
    }

    private func ink(_ field: NSTextField) {
      if field.currentEditor() != nil { return }
      let words = field.placeholderAttributedString?.string ?? field.placeholderString ?? ""
      guard !words.isEmpty, let font = field.font else { return }
      let wanted = NSAttributedString(
        string: words, attributes: [.foregroundColor: NSColor(Look.text3), .font: font])
      if field.placeholderAttributedString != wanted { field.placeholderAttributedString = wanted }
    }

    @objc private func left(_ notice: Notification) {
      // Once the box has let go of the keyboard.
      DispatchQueue.main.async { [weak self] in if let self, let field = self.field { self.ink(field) } }
    }

    private func field(in view: NSView, at place: NSRect) -> NSTextField? {
      if let field = view as? NSTextField, field.isEditable {
        return field.convert(field.bounds, to: nil).intersects(place) ? field : nil
      }
      return view.subviews.lazy.compactMap { self.field(in: $0, at: place) }.first
    }
  }
}
