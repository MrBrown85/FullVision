import SwiftUI
import TeacherKit
import UIKit

/// A deck of cards, one for each student, as the web phone page has it (teacher-mobile/card-stack.ts): the front card goes
/// with the finger and tilts, the next one rises under it, and a flick sends it off. Left is the next student, right the
/// one before, and the class goes round.
struct DeckView<Face: View>: View {
  let deck: Deck
  @ViewBuilder let face: (Door.StudentId) -> Face
  @State private var width: CGFloat = 393

  var body: some View {
    ZStack {
      ForEach(deck.cards) { card in
        face(card.student)
          .background(.white, in: .rect(cornerRadius: 20))
          .clipShape(.rect(cornerRadius: 20))
          .background { CardShadow() }
          .modifier(Placed(card: card, deck: deck))
          .accessibilityHidden(card.place != .front)
          .allowsHitTesting(card.place == .front)
      }
    }
    .contentShape(.rect)
    .gesture(SidewaysPan(moved: pulled, ended: letGo))
    .onGeometryChange(for: CGFloat.self, of: \.size.width) { width = $0 }
    .sensoryFeedback(.impact(weight: .light), trigger: deck.turned)
    .accessibilityScrollAction { edge in
      if edge == .trailing { send(.next, speed: 0) }
      if edge == .leading { send(.before, speed: 0) }
    }
    .accessibilityAction(named: "Next Student") { send(.next, speed: 0) }
    .accessibilityAction(named: "Student Before") { send(.before, speed: 0) }
  }

  /// A class of one has nowhere to go: its card gives a little and comes back.
  private func pulled(_ x: CGFloat) { deck.pull = deck.canTurn ? x : x * 0.2 }

  private func letGo(_ x: CGFloat, _ speed: CGFloat) {
    // Far enough, or a flick the same way.
    let isFlick = abs(speed) > 400 && (speed < 0) == (x < 0)
    guard deck.canTurn, abs(x) > 100 || isFlick else {
      return withAnimation(.smooth(duration: 0.24)) { deck.pull = 0 }
    }
    send(x < 0 ? .next : .before, speed: abs(speed))
  }

  /// Off it goes at the speed the finger left it.
  private func send(_ way: Deck.Way, speed: CGFloat) {
    let off = DeckLook.off(width)
    deck.turn(way, x: way == .next ? -off : off, seconds: DeckLook.seconds(off - abs(deck.pull), speed))
  }
}

@MainActor enum DeckLook {
  static func off(_ width: CGFloat) -> CGFloat { width * 1.35 }

  /// An ease-out starts at about 1.7 times its average speed, so the card leaves the finger without a jerk.
  static func seconds(_ distance: CGFloat, _ speed: CGFloat) -> Double {
    min(0.34, max(0.18, 1.7 * distance / max(speed, 1)))
  }
}

/// Under the card and not of it, so the shadow is drawn once and moves with it.
private struct CardShadow: View {
  var body: some View {
    RoundedRectangle(cornerRadius: 20).fill(.white).shadow(color: .black.opacity(0.12), radius: 9, y: 3)
  }
}

/// Where a card is. It alone reads how far the front one is pulled, so a drag moves the cards and draws none of them again.
private struct Placed: ViewModifier {
  let card: Deck.Card
  let deck: Deck
  @Environment(\.accessibilityReduceMotion) private var still
  @State private var isOut = false
  /// Where it was let go, for Reduce Motion: there it fades.
  @State private var last: CGFloat = 0

  func body(content: Content) -> some View {
    let depth = depth
    content
      .scaleEffect(1 - 0.045 * depth, anchor: .bottom)
      .offset(x: x, y: 9 * depth)
      .rotationEffect(.degrees(still ? 0 : x * 0.04))
      .animation(motion, value: card.place)
      .opacity(opacity)
      .animation(.easeOut(duration: 0.2), value: isOut)
      .animation(isGone ? .easeIn(duration: 0.3) : nil, value: isGone)
      .zIndex(order)
      .onAppear { isOut = true }
      .onChange(of: isFront ? deck.pull : 0) { before, _ in if isFront { last = before } }
      .task(id: isGone) {
        guard isGone, (try? await Task.sleep(for: .seconds(0.4))) != nil else { return }
        deck.clear(card.id)
      }
  }

  private var isFront: Bool { card.place == .front }
  private var isGone: Bool { if case .gone = card.place { true } else { false } }

  private var x: CGFloat {
    switch card.place {
    case .front: deck.pull
    case .gone(let x, _): still ? last : x
    default: 0
    }
  }

  /// How far down the deck: the ones behind come up as the front one is pulled away.
  private var depth: CGFloat {
    let up = min(1, abs(deck.pull) / 260)
    return switch card.place {
    case .front, .gone: 0
    case .next, .before: 1 - up
    case .after: 2 - up
    }
  }

  private var opacity: Double {
    switch card.place {
    case .gone: 0
    case .before: deck.pull > 0 ? 1 : 0
    case .next: isOut && deck.pull <= 0 ? 1 : 0
    default: isOut ? 1 : 0
    }
  }

  private var order: Double {
    switch card.place {
    // The last to leave is the lowest of those leaving.
    case .gone: 1000 - Double(card.id % 500)
    case .front: 3
    case .next, .before: 2
    case .after: 1
    }
  }

  private var motion: Animation? {
    if case .gone(_, let seconds) = card.place { return still ? nil : .easeOut(duration: seconds) }
    return still ? nil : .smooth(duration: 0.3)
  }
}

/// A finger that goes sideways. One that goes up or down is the card's own scrolling, which waits only until it is known
/// which this is.
private struct SidewaysPan: UIGestureRecognizerRepresentable {
  let moved: (CGFloat) -> Void
  let ended: (_ x: CGFloat, _ speed: CGFloat) -> Void

  final class Judge: NSObject, UIGestureRecognizerDelegate {
    func gestureRecognizerShouldBegin(_ recognizer: UIGestureRecognizer) -> Bool {
      guard let pan = recognizer as? UIPanGestureRecognizer else { return false }
      let speed = pan.velocity(in: pan.view)
      return abs(speed.x) > abs(speed.y) * 1.3
    }

    func gestureRecognizer(
      _ recognizer: UIGestureRecognizer, shouldBeRequiredToFailBy other: UIGestureRecognizer
    ) -> Bool {
      other.view is UIScrollView && other is UIPanGestureRecognizer
    }
  }

  func makeCoordinator(converter: CoordinateSpaceConverter) -> Judge { Judge() }

  func makeUIGestureRecognizer(context: Context) -> UIPanGestureRecognizer {
    let pan = UIPanGestureRecognizer()
    pan.maximumNumberOfTouches = 1
    pan.delegate = context.coordinator
    return pan
  }

  func handleUIGestureRecognizerAction(_ pan: UIPanGestureRecognizer, context: Context) {
    switch pan.state {
    // From where it was known to be sideways, so the card doesn't jump to the finger.
    case .began: pan.setTranslation(.zero, in: pan.view)
    case .changed: moved(pan.translation(in: pan.view).x)
    case .ended: ended(pan.translation(in: pan.view).x, pan.velocity(in: pan.view).x)
    case .cancelled, .failed: ended(0, 0)
    default: break
    }
  }
}
