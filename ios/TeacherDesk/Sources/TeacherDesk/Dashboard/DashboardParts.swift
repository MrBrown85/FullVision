import AppKit
import SwiftUI

/// The white box of one part of the Dashboard. What is in it never makes it bigger: it has the room the page gives it.
struct DashboardTile<Inside: View>: View {
  let height: CGFloat?
  var padding = EdgeInsets(top: Look.space4, leading: Look.space5, bottom: Look.space4, trailing: Look.space5)
  @ViewBuilder let inside: Inside

  var body: some View {
    Color.clear
      .overlay(alignment: .topLeading) { inside.padding(padding) }
      .frame(height: height)
      .clipShape(.rect(cornerRadius: Look.radius))
      .modifier(Paper())
      .accessibilityElement(children: .contain)
  }
}

/// A tile's name.
struct TileTitle: View {
  let words: String
  var size = Look.textLg
  var weight = Font.Weight.semibold

  var body: some View {
    Text(words)
      .font(.system(size: size, weight: weight))
      .lineLimit(1)
      .fixedSize()
      .accessibilityAddTraits(.isHeader)
      .accessibilityHeading(.h2)
  }
}

/// A student's initials on their own colour, as the student list has them. The name is beside it, so VoiceOver skips it.
struct Initials: View {
  let initials: String
  let colour: String

  var body: some View {
    Text(initials)
      .font(.system(size: Look.text2xs, weight: .bold, design: .monospaced))
      .foregroundStyle(Look.onFill)
      .frame(width: 28, height: 28)
      .background(Look.colour(colour), in: .circle)
      .accessibilityHidden(true)
  }
}

/// Blue words that go to another page.
struct Way: View {
  let words: String
  var size = Look.textSm
  let go: () -> Void

  init(_ words: String, size: CGFloat = Look.textSm, go: @escaping () -> Void) {
    (self.words, self.size, self.go) = (words, size, go)
  }

  var body: some View {
    Button(action: go) { UnderlinedWords(words: words) }
      .buttonStyle(.plain)
      .font(.system(size: size, weight: .semibold))
      .foregroundStyle(Look.link)
      .pointerStyle(.link)
      .accessibilityAddTraits(.isLink)
  }
}

/// Words with a line under them while the pointer is on them, as a link has.
struct UnderlinedWords: View {
  let words: String
  var lines = 1
  @State private var isOver = false

  var body: some View {
    Text(words).underline(isOver).lineLimit(lines).contentShape(.rect).onHover { isOver = $0 }
  }
}

/// A card beside what the pointer rests on, in a window of its own, so no tile cuts it (Parts/CardPanel.swift). `at` is
/// where, in the view this lies behind. Nil puts it away.
struct RestingCard<Card: View>: NSViewRepresentable {
  let at: CGRect?
  @ViewBuilder let card: () -> Card

  func makeNSView(context: Context) -> RestingAnchor { RestingAnchor() }

  func updateNSView(_ anchor: RestingAnchor, context: Context) {
    if let at { anchor.show(card(), at: at) } else { anchor.hide() }
  }

  static func dismantleNSView(_ anchor: RestingAnchor, coordinator: ()) { anchor.hide() }
}

final class RestingAnchor: NSView {
  private static let widest: CGFloat = 320
  private let panel = CardPanel()
  private var shown: CGRect?
  private var waiting: Task<Void, Never>?

  override var isFlipped: Bool { true }
  override func hitTest(_ point: NSPoint) -> NSView? { nil }

  func show(_ card: some View, at place: CGRect) {
    guard place != shown else { return }
    // Straight on to the next once one is up. Before that the pointer rests first, so crossing the page flashes none.
    let pause: Duration = shown == nil ? .milliseconds(150) : .zero
    shown = place
    waiting?.cancel()
    waiting = Task { [weak self] in
      try? await Task.sleep(for: pause)
      guard !Task.isCancelled, let self, let window else { return }
      let onScreen = window.convertToScreen(convert(place, to: nil))
      panel.show(card, within: Self.widest, over: window) { CardPanel.centred($0, under: onScreen, in: window.frame) }
    }
  }

  func hide() {
    guard shown != nil else { return }
    shown = nil
    waiting?.cancel()
    panel.hide()
  }

  override func viewDidMoveToWindow() {
    super.viewDidMoveToWindow()
    if window == nil { hide() }
  }
}

/// What a resting card is drawn on: a white one with an edge.
struct RestingPaper: ViewModifier {
  func body(content: Content) -> some View {
    content
      .font(.system(size: Look.textSm))
      .foregroundStyle(Look.text)
      .padding(.horizontal, Look.space3)
      .padding(.vertical, Look.space2)
      .background(Look.surface, in: .rect(cornerRadius: Look.radiusSm))
      .overlay { RoundedRectangle(cornerRadius: Look.radiusSm).strokeBorder(Look.dividerStrong) }
  }
}

/// The dark tip that names what the pointer is on.
struct RestingTip: View {
  let words: String

  var body: some View {
    Text(words)
      .font(.system(size: Look.textSm))
      .foregroundStyle(Look.surface)
      .padding(.horizontal, Look.space3)
      .padding(.vertical, Look.space2)
      .background(Look.text, in: .rect(cornerRadius: Look.radiusSm))
  }
}

/// The page is on its way. A quick one never shows it (app/Opening.module.css).
struct OpeningPart: View {
  @State private var isSlow = false

  var body: some View {
    ProgressView()
      .opacity(isSlow ? 1 : 0)
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .animation(Look.easeOut(0.2), value: isSlow)
      .task {
        try? await Task.sleep(for: .milliseconds(400))
        isSlow = true
      }
  }
}

/// What was just graded, once the Grader is closed. It rises as it comes, and goes at once (ui/UndoMessage.module.css).
struct GradedMessage: View {
  let grader: Grader?
  @Environment(\.accessibilityReduceMotion) private var isStill

  var body: some View {
    let told = grader?.told
    ZStack {
      if let grader, let told {
        UndoMessage(words: told.words, undo: told.change.map { change in { grader.takeBack(change) } })
      }
    }
    .animation(isStill || told == nil ? nil : Look.easeOut(Look.durationNormal), value: told?.words)
  }
}
