import SwiftUI

/// A bulletin held down, or tapped twice, by the one who got it, as Messages lifts a message: it comes off the page
/// where it is, the rest blurs, the six reactions float over it and Copy sits under it. A tap anywhere else puts it back.
struct LiftedBulletin<Bubble: View>: View {
  /// Where the bubble is on the screen.
  let from: CGRect
  /// Held down, it is a little smaller, and springs up from that.
  @State var isPressed: Bool
  let tapbacks: Tapbacks?
  /// What Copy copies; nil for a bulletin with no words.
  let words: String?
  /// The bubble, with its reaction on its corner or, while the six are up, without.
  @ViewBuilder let bubble: (_ hasBadge: Bool) -> Bubble
  /// It is back in its place.
  let done: () -> Void
  @State private var isUp = false
  @State private var barWidth: CGFloat = 0
  @Environment(\.accessibilityReduceMotion) private var still

  private static var bar: CGFloat { 56 }
  private static var menu: CGFloat { 48 }
  private static var gap: CGFloat { 10 }
  private var motion: Animation { still ? .easeOut(duration: 0.15) : .spring(duration: 0.34, bounce: 0.22) }

  var body: some View {
    GeometryReader { page in
      let screen = page.frame(in: .global)
      let over = tapbacks == nil ? 0 : Self.bar + Self.gap
      let under = words == nil ? 0 : Self.menu + Self.gap
      // One taller than the screen has room for is shown smaller, whole.
      let scale = min(1, (screen.height - over - under - 16) / max(1, from.height))
      let tall = from.height * scale
      let rest = min(max(from.minY, screen.minY + 8 + over), screen.maxY - 8 - under - tall)
      let top = (isUp ? rest : from.minY) - screen.minY
      ZStack(alignment: .topLeading) {
        Color.clear.contentShape(.rect).onTapGesture { close() }
          .accessibilityLabel("Close").accessibilityAddTraits(.isButton)
        bubble(!isUp)
          .frame(width: from.width, height: from.height)
          .allowsHitTesting(false)
          .scaleEffect(isPressed ? 0.96 : 1)
          .scaleEffect(isUp ? scale : 1, anchor: .topLeading)
          .offset(x: from.minX - screen.minX, y: top)
        if let tapbacks {
          TapbackBar(tapbacks: tapbacks, isUp: isUp) { close(after: .milliseconds(160)) }
            .onGeometryChange(for: CGFloat.self) {
              $0.size.width
            } action: {
              barWidth = $0
            }
            .scaleEffect(isUp || still ? 1 : 0.3, anchor: .bottomTrailing)
            .opacity(isUp ? 1 : 0)
            .offset(x: barStart(screen), y: top - Self.gap - Self.bar)
        }
        if let words {
          copy(words)
            .scaleEffect(isUp || still ? 1 : 0.3, anchor: .topLeading)
            .opacity(isUp ? 1 : 0)
            .offset(x: from.minX - screen.minX + 8, y: top + tall + Self.gap)
        }
      }
    }
    .background { Rectangle().fill(.ultraThinMaterial).opacity(isUp ? 1 : 0).ignoresSafeArea() }
    .onAppear { withAnimation(motion) { (isUp, isPressed) = (true, false) } }
    .accessibilityAction(.escape) { close() }
  }

  /// Over the corner the reaction goes on, and all on the screen.
  private func barStart(_ screen: CGRect) -> CGFloat {
    max(12, min(from.maxX - screen.minX + 24, screen.width - 12) - barWidth)
  }

  private func copy(_ words: String) -> some View {
    Button {
      UIPasteboard.general.string = words
      close()
    } label: {
      Label("Copy", systemImage: "doc.on.doc").foregroundStyle(Color.ink)
        .padding(.horizontal, 20).frame(minWidth: 160, minHeight: Self.menu, alignment: .leading)
        .contentShape(.capsule)
    }
    .buttonStyle(.plain)
    .glassEffect(.regular.interactive(), in: .capsule)
  }

  private func close(after wait: Duration = .zero) {
    Task {
      try? await Task.sleep(for: wait)
      withAnimation(motion, completionCriteria: .logicallyComplete) {
        isUp = false
      } completion: {
        done()
      }
    }
  }
}
