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

/// The Grader's own window, whose card grows from what was pressed.
final class GraderWindow: BoxWindow {
  private let grader: Grader
  /// Where the Grader's card is, from the top left.
  private(set) var card = CGRect.zero
  /// An empty card, which grows while the page is made and stands for it until it is there.
  private var grows: NSView?
  private var isGrowing = false

  init(_ grader: Grader, over page: NSWindow) {
    self.grader = grader
    super.init(over: page)
    // Quit saves what is half typed, as closing does.
    preventsApplicationTerminationWhenModal = false
  }

  /// The page behind dims and the card starts at once. The page in it takes a moment to make, so that comes after.
  override func start(_ shown: AnyView) {
    super.start(AnyView(Color.clear))
    // Out of sight, and in its place, until the card has grown.
    host?.alphaValue = 0
    // Core Animation drops what is added before a window has first been drawn.
    CATransaction.flush()
    let under = NSRect(x: 0, y: top, width: room.bounds.width, height: room.bounds.height - top)
    if let card = grader.card(in: under) { grow(to: card) }
    let drawn = shown.padding(.top, top).environment(\.graderLanded) { [weak self] in self?.landed($0) }
    DispatchQueue.main.async { [weak self] in
      self?.host?.rootView = AnyView(drawn)
      self?.room.layoutSubtreeIfNeeded()
    }
  }

  /// A key pressed before the page is there is the Grader's, and it takes it once it is (GraderKeys.swift).
  override func keyDown(with event: NSEvent) {
    if card == .zero, let key = GridKey(event) { grader.early.append(key) } else { super.keyDown(with: event) }
  }

  /// Escape is one of the Grader's own keys (GraderKeys.swift): it can close less than the Grader.
  override func cancel() {}
  override func performClose(_ sender: Any?) { if attachedSheet == nil { grader.close() } }

  /// The card has its place: the page is there, and takes presses at once.
  private func landed(_ card: CGRect) {
    let isFirst = self.card == .zero
    self.card = card
    guard isFirst else { return }
    if grows == nil { grow(to: card) }
    if !isGrowing { shows() }
  }

  /// Grows a card to its place from what was pressed (features/grader/web/motion.ts).
  private func grow(to card: CGRect) {
    guard let from = pressed, !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion else { return }
    let grows = NSView(frame: from)
    grows.wantsLayer = true
    grows.layer?.backgroundColor = Ink.colour(Look.bg).resolved(in: effectiveAppearance)
    grows.layer?.cornerRadius = Look.radiusXl
    room.addSubview(grows, positioned: .below, relativeTo: host)
    guard let layer = grows.layer else { return }
    let was = (layer.position, layer.bounds)
    grows.frame = card
    (self.grows, isGrowing) = (grows, true)
    let easing = CAMediaTimingFunction(controlPoints: 0.2, 0.7, 0.2, 1)  // --motion-ease
    func move(_ key: String, _ from: Any, _ to: Any) {
      let move = CABasicAnimation(keyPath: key)
      (move.fromValue, move.toValue, move.duration, move.timingFunction) = (from, to, Look.motionBase, easing)
      layer.add(move, forKey: key)
    }
    move("position", was.0, layer.position)
    move("bounds", was.1, layer.bounds)
    // By the clock: the page must come whether or not the screen is drawing.
    DispatchQueue.main.asyncAfter(deadline: .now() + Look.motionBase) { [weak self] in
      self?.isGrowing = false
      if self?.card != .zero { self?.shows() }
    }
    // On its way before the page is made, which holds up everything else.
    CATransaction.flush()
  }

  private func shows() {
    host?.alphaValue = 1
    grows?.removeFromSuperview()
    grows = nil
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
