import AppKit
import SwiftUI
import TeacherKit

extension View {
  /// The Grader over this page, grown from what was pressed. `closed` is called once it has gone, whatever closed it.
  func grades(_ grader: Binding<Grader?>, closed: @escaping (Grader) -> Void) -> some View {
    background(GraderOpener(grader: grader, closed: closed))
  }
}

/// Puts the Grader over the window its page is in.
private struct GraderOpener: NSViewRepresentable {
  @Binding var grader: Grader?
  let closed: (Grader) -> Void

  func makeNSView(context: Context) -> Page { Page() }

  func updateNSView(_ page: Page, context: Context) {
    let (save, print) = (context.environment.savePanel, context.environment.printPanel)
    page.closed = { [closed, $grader] in
      $grader.wrappedValue = nil
      closed($0)
    }
    page.shows(grader) { grader, close in
      AnyView(
        GraderSheet(grader: grader, close: close)
          .environment(\.savePanel, save)
          .environment(\.printPanel, print)
          .environment(grader.desk))
    }
  }

  static func dismantleNSView(_ page: Page, coordinator: ()) { page.shut() }

  final class Page: NSView {
    typealias Drawn = (Grader, @escaping () -> Void) -> AnyView
    var closed: (Grader) -> Void = { _ in }
    private var asked: (grader: Grader, draws: Drawn)?
    private var open: GraderWindow?

    func shows(_ grader: Grader?, _ draws: @escaping Drawn) {
      guard grader !== asked?.grader else { return }
      shut()
      guard let grader else { return }
      asked = (grader, draws)
      // Not while SwiftUI is still drawing the page.
      DispatchQueue.main.async { [weak self] in self?.start() }
    }

    override func viewDidMoveToWindow() {
      super.viewDidMoveToWindow()
      start()
    }

    private func start() {
      guard open == nil, let asked, let window else { return }
      let made = GraderWindow(asked.grader, over: window)
      open = made
      made.start(asked.draws(asked.grader) { [weak self] in self?.shut() })
    }

    /// It goes at once, as the web's does, and the page under it has the keyboard again.
    func shut() {
      guard let grader = asked?.grader else { return }
      open?.leave()
      (asked, open) = (nil, nil)
      closed(grader)
    }
  }
}

/// The Grader's own window: clear, as big as the one under it, which it dims. A sheet would come down from the top and hold
/// the whole app still for a quarter of a second, once as it opens and once as it closes.
final class GraderWindow: NSWindow {
  private let grader: Grader
  /// The page's window, and the one that has the title bar: the page can be in a sheet itself.
  private weak var page: NSWindow?
  private weak var root: NSWindow?
  private let room = Room()
  private let dim = NSView()
  private var host: NSView?
  /// Where the Grader's card is, from the top left.
  private(set) var card = CGRect.zero
  private var watching: [any NSObjectProtocol] = []

  override var canBecomeKey: Bool { true }

  init(_ grader: Grader, over page: NSWindow) {
    self.grader = grader
    self.page = page
    var root = page
    while let under = root.sheetParent { root = under }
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
    add(dim)
  }

  /// As round as the window under it, which has no way to say how round that is.
  private func round() {
    dim.layer?.cornerRadius = root?.styleMask.contains(.fullScreen) == true ? 0 : Self.corner
  }

  private static var corner: CGFloat { if #available(macOS 26, *) { 26 } else { 10 } }

  /// How far down the page starts, under the title bar.
  private var top: CGFloat { root.map { $0.frame.height - $0.contentLayoutRect.maxY } ?? 0 }

  private func add(_ view: NSView) {
    view.frame = room.bounds
    view.autoresizingMask = [.width, .height]
    room.addSubview(view)
  }

  func start(_ shown: AnyView) {
    guard let page, let root else { return }
    let host = NSHostingView(
      rootView: shown.padding(.top, top).environment(\.graderLanded) { [weak self] in self?.landed($0) })
    host.sizingOptions = []
    self.host = host
    // Out of sight, and in its place, until it is known where that is.
    host.alphaValue = 0
    add(host)
    // All of it is laid out first, so it is ready as its card lands.
    room.layoutSubtreeIfNeeded()
    page.addChildWindow(self, ordered: .above)
    makeKey()
    let centre = NotificationCenter.default
    watching = [
      centre.addObserver(forName: NSWindow.didResizeNotification, object: root, queue: nil) { [weak self] _ in
        MainActor.assumeIsolated { self?.follow() }
      },
      // The keyboard is the Grader's, whatever gives it back to the page: a key must never reach the scores.
      centre.addObserver(forName: NSWindow.didBecomeKeyNotification, object: page, queue: nil) { [weak self] _ in
        MainActor.assumeIsolated { self?.keepKeyboard() }
      },
      centre.addObserver(forName: NSWindow.didBecomeKeyNotification, object: root, queue: nil) { [weak self] _ in
        MainActor.assumeIsolated { self?.keepKeyboard() }
      },
    ]
    hidesUnder(true)
  }

  private func follow() {
    guard let root else { return }
    round()
    setFrame(root.frame, display: true)
  }

  /// Something can still open over the whole window, as Report a Problem does. That has the keyboard until it closes.
  private func keepKeyboard() {
    if root?.attachedSheet == nil || root?.attachedSheet === page, page?.attachedSheet == nil { makeKey() }
  }

  /// VoiceOver finds nothing under it.
  private func hidesUnder(_ isHidden: Bool) {
    for one in [page, root] { one?.contentView?.setAccessibilityHidden(isHidden) }
  }

  // MARK: The Window menu's lines, and Close

  override func performClose(_ sender: Any?) { if attachedSheet == nil { grader.close() } }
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

  /// The card has its place. The first time, it grows to it from what was pressed (features/grader/web/motion.ts): the page
  /// is there and takes presses at once, held out of sight while its card grows.
  private func landed(_ card: CGRect) {
    let isFirst = self.card == .zero
    self.card = card
    guard isFirst, let host else { return }
    host.alphaValue = 1
    guard let from = pressed, !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion else { return }
    host.wantsLayer = true
    let grows = NSView(frame: from)
    grows.wantsLayer = true
    grows.layer?.backgroundColor = Ink.colour(Look.bg).resolved(in: effectiveAppearance)
    grows.layer?.cornerRadius = Look.radiusXl
    room.addSubview(grows, positioned: .below, relativeTo: host)
    guard let layer = grows.layer, let over = host.layer else { return }
    let was = (layer.position, layer.bounds)
    grows.frame = card
    let easing = CAMediaTimingFunction(controlPoints: 0.2, 0.7, 0.2, 1)  // --motion-ease
    func move(_ layer: CALayer, _ key: String, _ from: Any, _ to: Any) {
      let move = CABasicAnimation(keyPath: key)
      (move.fromValue, move.toValue, move.duration, move.timingFunction) = (from, to, Look.motionBase, easing)
      layer.add(move, forKey: key)
    }
    CATransaction.begin()
    CATransaction.setCompletionBlock { MainActor.assumeIsolated { grows.removeFromSuperview() } }
    move(layer, "position", was.0, layer.position)
    move(layer, "bounds", was.1, layer.bounds)
    move(over, "opacity", 0, 0)
    CATransaction.commit()
  }

  /// What was pressed, from this window's top left: the score, or where the mouse has just been.
  private var pressed: NSRect? {
    let isMouse = CGEventSource.secondsSinceLastEventType(.combinedSessionState, eventType: .leftMouseUp) < 1.5
    let mouse = NSRect(origin: NSEvent.mouseLocation, size: .zero).insetBy(dx: -20, dy: -16)
    guard let from = grader.from ?? (isMouse ? mouse : nil), frame.intersects(from) else { return nil }
    return room.convert(convertFromScreen(from), from: nil)
  }

  /// The dimmed page round the card, where a press closes the Grader. The title bar moves the window, as ever.
  func isBehind(_ event: NSEvent) -> Bool {
    guard event.window === self, attachedSheet == nil else { return false }
    let at = room.convert(event.locationInWindow, from: nil)
    guard card != .zero, !card.contains(at) else { return false }
    if at.y < top { root?.performDrag(with: event) } else { grader.close() }
    return true
  }

  func leave() {
    for one in watching { NotificationCenter.default.removeObserver(one) }
    watching = []
    hidesUnder(false)
    page?.removeChildWindow(self)
    orderOut(nil)
    contentView = nil
    page?.makeKey()
  }

  private final class Room: NSView {
    override var isFlipped: Bool { true }
  }
}

extension NSColor {
  fileprivate func resolved(in look: NSAppearance) -> CGColor {
    var made = cgColor
    look.performAsCurrentDrawingAppearance { made = cgColor }
    return made
  }
}

extension EnvironmentValues {
  /// Told where the Grader's card is.
  @Entry var graderLanded: (CGRect) -> Void = { _ in }
}
