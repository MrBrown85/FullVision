import AppKit

/// Gives the keyboard back to the box that had it when its window comes back to the front, with the caret where it was.
/// SwiftUI has one editor for every box in the app, and a box in another window takes it: without this, what is typed
/// next goes to no box. It hears every window, so no page does this for itself.
@MainActor
final class BoxKeeper: NSObject {
  private struct Left {
    weak var box: NSTextField?
    let selected: NSRange
  }

  private static let only = BoxKeeper()
  private var left: [ObjectIdentifier: Left] = [:]

  static func start() { _ = only }

  override private init() {
    super.init()
    let center = NotificationCenter.default
    center.addObserver(self, selector: #selector(leaves), name: NSWindow.didResignKeyNotification, object: nil)
    center.addObserver(self, selector: #selector(comesBack), name: NSWindow.didBecomeKeyNotification, object: nil)
  }

  @objc private func leaves(_ note: Notification) {
    guard let window = note.object as? NSWindow else { return }
    left = left.filter { $0.value.box != nil }
    let editor = window.firstResponder as? NSTextView
    left[ObjectIdentifier(window)] = (editor?.delegate as? NSTextField).flatMap { box in
      editor.map { Left(box: box, selected: $0.selectedRange()) }
    }
  }

  @objc private func comesBack(_ note: Notification) {
    // A window that has the keyboard somewhere keeps it there.
    guard let window = note.object as? NSWindow, let was = left.removeValue(forKey: ObjectIdentifier(window)),
      let box = was.box, box.window === window, window.firstResponder === window, window.makeFirstResponder(box),
      let editor = window.firstResponder as? NSTextView
    else { return }
    // A box given the keyboard selects all it holds, and the next letter would take its place.
    let end = editor.string.utf16.count
    let start = min(was.selected.location, end)
    editor.setSelectedRange(NSRange(location: start, length: min(was.selected.length, end - start)))
  }
}
