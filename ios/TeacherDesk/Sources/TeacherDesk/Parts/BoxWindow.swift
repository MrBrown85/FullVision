import AppKit
import SwiftUI

/// The window a box is in: clear, as big as the app's window under it, which it dims. A system sheet would hold the whole
/// app still for a quarter of a second, once as it opens and once as it closes. While it is there it has the keyboard, and
/// nothing under it can be pressed or found by VoiceOver.
class BoxWindow: NSWindow {
  /// The window its page is in, which can be a box itself, and the one that has the title bar.
  private(set) weak var page: NSWindow?
  private(set) weak var root: NSWindow?
  let room = Room()
  private let dim = NSView()
  private(set) var host: NSHostingView<AnyView>?
  private var watching: [any NSObjectProtocol] = []
  private var hasBeenPressed = false

  override var canBecomeKey: Bool { true }

  init(over page: NSWindow) {
    // What opens from a popover is over the page: the popover goes as it loses the keyboard.
    var page = page
    while !(page is BoxWindow), page.sheetParent == nil, !page.styleMask.contains(.titled), let under = page.parent {
      page = under
    }
    self.page = page
    var root = page
    while let under = root.sheetParent ?? (root as? BoxWindow)?.page { root = under }
    self.root = root
    super.init(contentRect: root.frame, styleMask: .borderless, backing: .buffered, defer: false)
    (isOpaque, backgroundColor, hasShadow, isReleasedWhenClosed) = (false, .clear, false, false)
    (animationBehavior, appearance) = (.none, root.appearance)
    collectionBehavior = .fullScreenAuxiliary
    setAccessibilitySubrole(.dialog)
    setAccessibilityModal(true)
    contentView = room
    dim.wantsLayer = true
    dim.layer?.backgroundColor = NSColor(Look.behindBox).cgColor
    dim.layer?.cornerCurve = .continuous
    round()
    fill(dim)
  }

  /// As round as the window under it, which has no way to say how round that is.
  private func round() {
    dim.layer?.cornerRadius = root?.styleMask.contains(.fullScreen) == true ? 0 : Self.corner
  }

  private static var corner: CGFloat { if #available(macOS 26, *) { 26 } else { 10 } }

  /// How far down the page starts, under the title bar.
  var top: CGFloat { root.map { $0.frame.height - $0.contentLayoutRect.maxY } ?? 0 }

  private func fill(_ view: NSView) {
    view.frame = room.bounds
    view.autoresizingMask = [.width, .height]
    room.addSubview(view)
  }

  func start(_ shown: AnyView) {
    guard let page, let root else { return }
    let host = NSHostingView(rootView: shown)
    host.sizingOptions = []
    self.host = host
    fill(host)
    // All of it is laid out first, so it is ready as it shows.
    room.layoutSubtreeIfNeeded()
    watch(root)
    sit(over: page)
    // On its way before the keyboard moves: everything the page draws by whether it has the keyboard is drawn again then.
    arrives()
    CATransaction.flush()
    makeKey()
  }

  /// How it comes. Nothing here: it is there at once.
  func arrives() {}

  private func sit(over page: NSWindow) {
    self.page = page
    page.contentView?.setAccessibilityHidden(true)
    page.addChildWindow(self, ordered: .above)
  }

  private func watch(_ root: NSWindow) {
    let centre = NotificationCenter.default
    func watch(_ name: NSNotification.Name, _ window: NSWindow?, _ does: @escaping @MainActor (BoxWindow) -> Void) {
      watching.append(
        centre.addObserver(forName: name, object: window, queue: nil) { [weak self] _ in
          MainActor.assumeIsolated { if let self { does(self) } }
        })
    }
    watch(NSWindow.didResizeNotification, root) { $0.follow() }
    // The keyboard is the box's, whatever gives it back to what is under it.
    watch(NSWindow.didBecomeKeyNotification, nil) { $0.keepKeyboard() }
  }

  private func follow() {
    guard let root else { return }
    round()
    setFrame(root.frame, display: true)
  }

  /// One of the system's own can still open over the whole window. That has the keyboard until it closes.
  private func keepKeyboard() {
    guard let page, NSApp.keyWindow === page || NSApp.keyWindow === root else { return }
    if page.attachedSheet == nil, root?.attachedSheet == nil || root?.attachedSheet === page { makeKey() }
  }

  /// It goes at once, with any box over it, and what is under it has the keyboard where it was.
  func leave() {
    // A box opened from this one goes with it. One that only opened later, from the page, stays over the page.
    contentView = nil
    host = nil
    let later = (childWindows ?? []).compactMap { $0 as? BoxWindow }
    for one in watching { NotificationCenter.default.removeObserver(one) }
    watching = []
    page?.contentView?.setAccessibilityHidden(false)
    let had = page
    page?.removeChildWindow(self)
    orderOut(nil)
    had?.makeKey()
    guard let had else { return }
    for one in later {
      removeChildWindow(one)
      one.sit(over: had)
      one.makeKey()
    }
  }

  /// What Escape does.
  func cancel() {}

  override func cancelOperation(_ sender: Any?) { cancel() }

  /// Nothing in the box took it.
  override func keyDown(with event: NSEvent) { if event.keyCode == 53 { cancel() } else { super.keyDown(with: event) } }

  /// Quit waits for this box, as it does for a system sheet, unless what is in it has told its window not to: a note and
  /// the Grader save what is half typed.
  var holdsQuit: Bool { preventsApplicationTerminationWhenModal }

  /// Quit waits for a box that is open.
  static var holdsQuit: Bool { NSApp.windows.contains { ($0 as? BoxWindow)?.holdsQuit == true && $0.isVisible } }

  /// The second press of a double click on what opened it is not an answer.
  override func sendEvent(_ event: NSEvent) {
    if event.type == .leftMouseDown {
      if event.clickCount > 1, !hasBeenPressed { return }
      hasBeenPressed = true
    }
    super.sendEvent(event)
  }

  // MARK: The Window menu's lines, and Close

  override func performClose(_ sender: Any?) { if attachedSheet == nil { cancel() } }
  override func performMiniaturize(_ sender: Any?) { root?.performMiniaturize(sender) }
  override func performZoom(_ sender: Any?) { root?.performZoom(sender) }
  override func toggleFullScreen(_ sender: Any?) { root?.toggleFullScreen(sender) }
  override func validateMenuItem(_ item: NSMenuItem) -> Bool {
    switch item.action {
    case #selector(performClose): attachedSheet == nil
    case #selector(performMiniaturize), #selector(performZoom), #selector(toggleFullScreen):
      root?.validateMenuItem(item) ?? false
    default: super.validateMenuItem(item)
    }
  }

  final class Room: NSView {
    override var isFlipped: Bool { true }
  }
}

extension NSWindow {
  /// The box over this window.
  var box: BoxWindow? { childWindows?.lazy.compactMap { $0 as? BoxWindow }.first }

  /// The last box over this window, or itself: what a system panel opens over.
  var front: NSWindow { box?.front ?? self }
}
