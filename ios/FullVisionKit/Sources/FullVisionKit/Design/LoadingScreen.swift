import SwiftUI

/// A whole screen on its way: the logo with its bars rising, and a new line under it every couple of seconds, as the web
/// pages have (`shared/loading-screen.css`). VoiceOver hears `label` alone.
public struct LoadingScreen: View {
  let label: String, lines: LoadingLines, opensApp: Bool
  @State private var shown = false

  /// `opensApp`: the app itself is opening, so it shows at once, with the name. Any other wait shows it only when it is
  /// more than a moment, so a quick screen doesn't flash.
  public init(_ label: String, lines: LoadingLines, opensApp: Bool = false) {
    (self.label, self.lines, self.opensApp) = (label, lines, opensApp)
  }

  public var body: some View {
    VStack(spacing: 14) {
      LoadingLogo()
      if opensApp { Text("FullVision").font(.title2.bold()).foregroundStyle(Color.ink) }
      TurningLine(lines)
    }
    .padding(24)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .background(opensApp ? Color.page : .clear)
    .opacity(opensApp || shown ? 1 : 0)
    .animation(.easeOut(duration: 0.2), value: shown)
    .task {
      try? await Task.sleep(for: .milliseconds(400))
      shown = true
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(label)
    .accessibilityAddTraits(.updatesFrequently)
  }
}

/// The four bars dip and rise one after another, never past their full height. The logo itself stays still, and so do the
/// bars under Reduce Motion.
public struct LoadingLogo: View {
  @Environment(\.accessibilityReduceMotion) private var still
  @State private var began = Date.now

  private struct Bar {
    let left: CGFloat, height: CGFloat, opacity: Double, delay: Double
  }
  private static let bars = [
    Bar(left: 13, height: 10, opacity: 0.55, delay: 0),
    Bar(left: 23, height: 17, opacity: 0.7, delay: 0.12),
    Bar(left: 33, height: 24, opacity: 0.85, delay: 0.24),
    Bar(left: 43, height: 31, opacity: 1, delay: 0.36),
  ]

  public init() {}

  public var body: some View {
    VStack(spacing: 6) {
      TimelineView(.animation(paused: still)) { time in
        ZStack(alignment: .topLeading) {
          RoundedRectangle(cornerRadius: 15).fill(Color(hex: 0x0071E3))
          ForEach(Self.bars, id: \.left) { bar in
            RoundedRectangle(cornerRadius: 2)
              .fill(.white.opacity(bar.opacity))
              .frame(width: 8, height: bar.height)
              .scaleEffect(y: still ? 1 : rise(time.date.timeIntervalSince(began) - bar.delay), anchor: .bottom)
              .offset(x: bar.left, y: 48 - bar.height)
          }
        }
        .frame(width: 64, height: 64)
      }
      Ellipse().fill(.black.opacity(0.08)).frame(width: 44, height: 6)
    }
  }

  /// From full height down to 0.55 of it and back, every 1.2 seconds.
  private func rise(_ seconds: Double) -> CGFloat {
    1 - 0.225 * (1 - cos(2 * .pi * max(0, seconds) / 1.2))
  }
}

/// A line, and another every couple of seconds.
public struct TurningLine: View {
  private let lines: [String]
  @State private var at: Int
  @State private var gone = false

  public init(_ lines: LoadingLines) {
    self.lines = lines.all
    _at = State(initialValue: Int.random(in: lines.all.indices))
  }

  public var body: some View {
    Text(lines[at])
      .font(.subheadline.weight(.medium))
      .foregroundStyle(Color.ink2)
      .multilineTextAlignment(.center)
      .opacity(gone ? 0 : 1)
      .animation(.easeInOut(duration: 0.2), value: gone)
      .task {
        while (try? await Task.sleep(for: .seconds(2))) != nil {
          gone = true
          try? await Task.sleep(for: .milliseconds(200))
          at = (at + 1) % lines.count
          gone = false
        }
      }
  }
}
