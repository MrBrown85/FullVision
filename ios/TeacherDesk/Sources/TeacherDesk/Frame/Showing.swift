import AppKit
import SwiftUI

extension EnvironmentValues {
  /// Whether the window can be seen: not minimised or closed, and the app not hidden. A page that asks the server every so often
  /// stops while it can't.
  @Entry var isShowing = true
}

/// Says so to everything in the window.
struct Showing: ViewModifier {
  @State private var isShowing = true

  func body(content: Content) -> some View {
    content.environment(\.isShowing, isShowing).background(WindowWatched { isShowing = $0 })
  }
}

private struct WindowWatched: NSViewRepresentable {
  let tell: (Bool) -> Void

  func makeNSView(context: Context) -> Watcher { Watcher() }
  func updateNSView(_ view: Watcher, context: Context) { view.tell = tell }

  final class Watcher: NSView {
    var tell: (Bool) -> Void = { _ in }
    private var isAway = false
    private var isHiddenApp = false
    private let ofWindow = [
      NSWindow.didMiniaturizeNotification, NSWindow.willCloseNotification, NSWindow.didDeminiaturizeNotification,
      NSWindow.didBecomeKeyNotification,
    ]

    override func viewDidMoveToWindow() {
      super.viewDidMoveToWindow()
      let (center, app) = (NotificationCenter.default, NSApplication.shared)
      center.removeObserver(self)
      guard let window else { return }
      for name in ofWindow { center.addObserver(self, selector: #selector(heard), name: name, object: window) }
      for name in [NSApplication.didHideNotification, NSApplication.didUnhideNotification] {
        center.addObserver(self, selector: #selector(heard), name: name, object: app)
      }
      (isAway, isHiddenApp) = (window.isMiniaturized, app.isHidden)
      // Not while the window is being drawn.
      Task { say() }
    }

    @objc private func heard(_ news: Notification) {
      switch news.name {
      case NSWindow.didMiniaturizeNotification, NSWindow.willCloseNotification: isAway = true
      case NSApplication.didHideNotification: isHiddenApp = true
      case NSApplication.didUnhideNotification: isHiddenApp = false
      default: isAway = false
      }
      say()
    }

    private func say() { tell(!isAway && !isHiddenApp) }
  }
}
