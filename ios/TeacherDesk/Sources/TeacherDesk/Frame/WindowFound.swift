import AppKit
import SwiftUI

/// The window a view is in, for the Mac's print window to open over.
struct WindowFound: NSViewRepresentable {
  let found: (NSWindow?) -> Void

  func makeNSView(context: Context) -> Finder { Finder(found) }
  func updateNSView(_ view: Finder, context: Context) {}

  final class Finder: NSView {
    private let found: (NSWindow?) -> Void

    init(_ found: @escaping (NSWindow?) -> Void) {
      self.found = found
      super.init(frame: .zero)
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { nil }

    override func viewDidMoveToWindow() {
      super.viewDidMoveToWindow()
      let now = window
      Task { found(now) }  // Not while the window is being drawn.
    }
  }
}
