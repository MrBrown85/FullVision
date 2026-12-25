import AppKit
import SwiftUI

extension View {
  /// A box over the page (ui/Box.tsx), written as `sheet` is. It closes with what it was opened from: a page, a class or a
  /// student gone from the screen takes its box along.
  func box<Item: Identifiable, Inside: View>(
    item: Binding<Item?>, onDismiss: (() -> Void)? = nil, @ViewBuilder content: @escaping (Item) -> Inside
  ) -> some View {
    modifier(
      BoxOver(
        id: item.wrappedValue.map { AnyHashable($0.id) },
        shown: item.wrappedValue.map { one in { AnyView(content(one)) } },
        shut: { item.wrappedValue = nil }, gone: onDismiss))
  }

  func box<Inside: View>(
    isPresented: Binding<Bool>, onDismiss: (() -> Void)? = nil, @ViewBuilder content: @escaping () -> Inside
  ) -> some View {
    modifier(
      BoxOver(
        id: isPresented.wrappedValue ? AnyHashable(true) : nil,
        shown: isPresented.wrappedValue ? { AnyView(content()) } : nil,
        shut: { isPresented.wrappedValue = false }, gone: onDismiss))
  }

  /// Only its own buttons close the box this is in: not Escape, and not a press beside it.
  func boxMustAnswer(_ must: Bool = true) -> some View { preference(key: MustAnswer.self, value: must) }

  /// A press beside the box this is in does what Escape does. Only a question has it: nothing is chosen or typed there.
  func boxShutsOutside() -> some View { preference(key: ShutsOutside.self, value: true) }
}

/// Closes the box this is in: `@Environment(\.shutsBox) private var dismiss`.
struct ShutsBox {
  fileprivate var does: @MainActor () -> Void = {}
  @MainActor func callAsFunction() { does() }
}

extension EnvironmentValues {
  @Entry var shutsBox = ShutsBox()
}

private struct MustAnswer: PreferenceKey {
  static let defaultValue = false
  static func reduce(value: inout Bool, nextValue: () -> Bool) { value = value || nextValue() }
}

/// A class's box goes with the class.
private struct ShutsOutside: PreferenceKey {
  static let defaultValue = false
  static func reduce(value: inout Bool, nextValue: () -> Bool) { value = value || nextValue() }
}

private struct BoxOver: ViewModifier {
  let id: AnyHashable?
  let shown: (() -> AnyView)?
  let shut: () -> Void
  let gone: (() -> Void)?
  @Environment(Desk.self) private var desk: Desk?

  func body(content: Content) -> some View {
    content
      .background(BoxOpener(id: id, shown: shown, shut: shut, gone: gone))
      .onChange(of: desk?.classId) { if id != nil { shut() } }
  }
}

private struct BoxOpener: NSViewRepresentable {
  let id: AnyHashable?
  let shown: (() -> AnyView)?
  let shut: () -> Void
  let gone: (() -> Void)?

  func makeNSView(context: Context) -> Page { Page() }

  func updateNSView(_ page: Page, context: Context) {
    (page.shut, page.gone) = (shut, gone)
    page.shows(id, shown, context.environment)
  }

  static func dismantleNSView(_ page: Page, coordinator: ()) { page.close() }

  final class Page: NSView {
    var shut: () -> Void = {}
    var gone: (() -> Void)?
    private var id: AnyHashable?
    private var drawn: AnyView?
    private var open: Opened?

    func shows(_ id: AnyHashable?, _ shown: (() -> AnyView)?, _ around: EnvironmentValues) {
      if id != self.id { close() }
      guard let id, let shown else { return }
      self.id = id
      let drawn = AnyView(
        BoxDrawn(inside: shown()) { [weak self] tells in
          // It is drawn before it is kept.
          DispatchQueue.main.async { if let open = self?.open { tells(open) } }
        }
        .deskLook()
        .environment(\.shutsBox, ShutsBox { [weak self] in self?.shutByHand() })
        .modifier(FromPage(page: around)))
      self.drawn = drawn
      if let open { open.host?.rootView = drawn } else { DispatchQueue.main.async { [weak self] in self?.start() } }
    }

    override func viewDidMoveToWindow() {
      super.viewDidMoveToWindow()
      if window == nil { putAway() } else { start() }
    }

    private func start() {
      guard open == nil, let drawn, id != nil, var under = window else { return }
      while let over = under.box { under = over }
      let made = Opened(over: under)
      made.whenCancelled = { [weak self] in self?.shutByHand() }
      open = made
      made.start(drawn)
      made.fadeIn()
      made.focusFirst()
    }

    /// It closes when what opened it says so, which an answer that is still being saved puts off.
    private func shutByHand() { if id != nil { shut() } }

    func close() {
      guard id != nil else { return }
      (id, drawn) = (nil, nil)
      putAway()
      gone?()
    }

    private func putAway() {
      let was = open
      open = nil
      was?.leave()
    }
  }
}

/// Whether a screen reader is asking is this window's own to say: the page may have been drawn before one was.
private struct FromPage: ViewModifier {
  let page: EnvironmentValues
  @Environment(\.accessibilityEnabled) private var isSpoken

  func body(content: Content) -> some View { content.environment(\.self, with(isSpoken)) }

  private func with(_ isSpoken: Bool) -> EnvironmentValues {
    var own = page.inBox
    own.accessibilityEnabled = isSpoken
    return own
  }
}

extension EnvironmentValues {
  /// What a box takes from its page: everything but how the page draws its own words and controls.
  fileprivate var inBox: EnvironmentValues {
    var own = self
    (own.controlSize, own.isEnabled, own.multilineTextAlignment) = (.regular, true, .leading)
    (own.lineLimit, own.labelsVisibility, own.keepsMacLook) = (nil, .automatic, false)
    // The page's window gives the keyboard to this one.
    (own.controlActiveState, own.appearsActive) = (.key, true)
    return own
  }
}

private final class Opened: BoxWindow {
  var mustAnswer = false
  var shutsOutside = false
  /// Where the box is, from the top left.
  var place = CGRect.zero
  var whenCancelled: () -> Void = {}

  override func cancel() { if !mustAnswer { whenCancelled() } }

  override func sendEvent(_ event: NSEvent) {
    let at = CGPoint(x: event.locationInWindow.x, y: frame.height - event.locationInWindow.y)
    if event.type == .leftMouseDown, event.clickCount == 1, shutsOutside, !place.isEmpty, !place.contains(at) {
      pressedOutside()
    } else {
      super.sendEvent(event)
    }
  }

  private func pressedOutside() {
    guard !mustAnswer, attachedSheet == nil else { return }
    let escape = NSEvent.keyEvent(
      with: .keyDown, location: .zero, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime,
      windowNumber: windowNumber, context: nil, characters: "\u{1B}", charactersIgnoringModifiers: "\u{1B}",
      isARepeat: false, keyCode: 53)
    if let escape, !performKeyEquivalent(with: escape) { sendEvent(escape) }
  }

  /// It fades in with the page's dimming. Nothing in it moves, so Reduce Motion has the same.
  func fadeIn() {
    room.wantsLayer = true
    // What is added in the turn that shows a new window is thrown away.
    CATransaction.flush()
    let fade = CABasicAnimation(keyPath: "opacity")
    (fade.fromValue, fade.duration) = (0, Look.durationNormal)
    fade.timingFunction = CAMediaTimingFunction(name: .easeOut)
    room.layer?.add(fade, forKey: "arrives")
  }

  /// The first box to type in has the keyboard, unless what is shown has given it away already.
  func focusFirst() {
    DispatchQueue.main.async { [weak self] in
      guard let self, firstResponder == nil || firstResponder === self else { return }
      makeFirstResponder(host?.firstTextBox ?? host)
    }
  }
}

extension NSView {
  fileprivate var firstTextBox: NSView? {
    if let text = self as? NSTextField, text.isEditable, text.isEnabled { return text }
    return subviews.lazy.compactMap(\.firstTextBox).first
  }
}

/// The box itself, in the middle of the page: as big as what is in it, and never past the window's edge.
private struct BoxDrawn: View {
  let inside: AnyView
  let says: (@escaping (Opened) -> Void) -> Void

  var body: some View {
    BoxRoom {
      inside
        .clipShape(.rect(cornerRadius: Look.radiusLg))
        .onSurface(Look.radiusLg, Look.shadowLg)
        .onPreferenceChange(MustAnswer.self) { [says] must in
          MainActor.assumeIsolated { says { $0.mustAnswer = must } }
        }
        .onPreferenceChange(ShutsOutside.self) { [says] shuts in
          MainActor.assumeIsolated { says { $0.shutsOutside = shuts } }
        }
        .onGeometryChange(for: CGRect.self) {
          $0.frame(in: .global)
        } action: { place in
          says { $0.place = place }
        }
    }
    .accessibilityElement(children: .contain)
  }
}

private struct BoxRoom: Layout {
  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    proposal.replacingUnspecifiedDimensions()
  }

  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
    guard let inside = subviews.first else { return }
    let most = CGSize(width: bounds.width - Look.space8, height: bounds.height - Look.space8)
    let wants = inside.sizeThatFits(.unspecified)
    let width = min(wants.width, most.width)
    let height = min(inside.sizeThatFits(ProposedViewSize(width: width, height: nil)).height, most.height)
    inside.place(
      at: CGPoint(x: bounds.midX, y: bounds.midY), anchor: .center,
      proposal: ProposedViewSize(width: width, height: height))
  }
}
