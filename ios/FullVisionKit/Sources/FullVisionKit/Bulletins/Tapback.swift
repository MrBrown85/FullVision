import SwiftUI

/// A reaction to a bulletin: one of the six Messages has, by the word the server keeps (shared/data-bulletins.ts,
/// BULLETIN_REACTIONS; migrations/2026121902).
public enum Tapback: String, CaseIterable, Identifiable, Sendable {
  case heart
  case thumbsUp = "thumbs_up"
  case thumbsDown = "thumbs_down"
  case haha
  case emphasize
  case question

  public var id: String { rawValue }

  /// A word kept before 2026121902: Got It and Done were both a thumbs up.
  public init?(word: String?) {
    guard let word else { return nil }
    self.init(rawValue: ["got_it", "done"].contains(word) ? "thumbs_up" : word)
  }

  public var emoji: String {
    switch self {
    case .heart: "\u{2764}\u{FE0F}"
    case .thumbsUp: "\u{1F44D}"
    case .thumbsDown: "\u{1F44E}"
    case .haha: "\u{1F602}"
    case .emphasize: "\u{203C}\u{FE0F}"
    case .question: "\u{2753}"
    }
  }

  /// As VoiceOver reads it.
  public var name: String {
    switch self {
    case .heart: "Heart"
    case .thumbsUp: "Thumbs Up"
    case .thumbsDown: "Thumbs Down"
    case .haha: "Ha Ha"
    case .emphasize: "Exclamation Marks"
    case .question: "Question Mark"
    }
  }
}

/// A bubble a reader may react to: their own reaction, and what a choice does.
public struct Tapbacks {
  let chosen: Tapback?
  let pick: (Tapback) -> Void

  public init(chosen: Tapback?, pick: @escaping (Tapback) -> Void) { (self.chosen, self.pick) = (chosen, pick) }
}

/// The six in one bar, as Messages shows them over a message held down. The one chosen is circled.
struct TapbackBar: View {
  let tapbacks: Tapbacks
  /// The six come up one after another.
  let isUp: Bool
  let done: () -> Void
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    HStack(spacing: 2) {
      ForEach(Array(Tapback.allCases.enumerated()), id: \.element) { at, tapback in
        let isOn = tapbacks.chosen == tapback
        Button {
          tapbacks.pick(tapback)
          done()
        } label: {
          Text(tapback.emoji)
            .font(.title2)
            .frame(width: 44, height: 44)
            .background(isOn ? Color(hex: 0x0A7AFF) : .clear, in: .circle)
        }
        .buttonStyle(.plain)
        .scaleEffect(isUp || still ? 1 : 0.2)
        .animation(still ? nil : .spring(duration: 0.35, bounce: 0.4).delay(isUp ? Double(at) * 0.03 : 0), value: isUp)
        .accessibilityLabel(tapback.name)
        .accessibilityAddTraits(isOn ? .isSelected : [])
      }
    }
    .padding(6)
    .glassEffect(.regular, in: .capsule)
  }
}

/// The reader's own reaction, on the bubble's top corner, as Messages shows a tapback.
struct TapbackBadge: View {
  let tapback: Tapback

  var body: some View {
    Text(tapback.emoji)
      .font(.callout)
      .frame(width: 32, height: 32)
      .background(Color(hex: 0x0A7AFF), in: .circle)
      .overlay { Circle().stroke(.white, lineWidth: 2) }
      .accessibilityHidden(true)
  }
}
