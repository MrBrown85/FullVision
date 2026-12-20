import SwiftUI

extension EnvironmentValues {
  /// How far the feed is pulled left to show the bulletins' times.
  @Entry var bulletinTimesPull: CGFloat = 0
}

extension View {
  /// On the feed: pulling it left shows every bulletin's time at the right, as Messages does, and letting go hides
  /// them again.
  public func showsBulletinTimes() -> some View { modifier(TimesPull()) }

  /// On one bulletin's row: it slides left with the pull, and its time comes in from the right edge.
  public func bulletinTime(_ time: String) -> some View { modifier(TimeColumn(time: time)) }
}

private struct TimesPull: ViewModifier {
  @State private var pull: CGFloat = 0

  func body(content: Content) -> some View {
    content
      .environment(\.bulletinTimesPull, pull)
      .simultaneousGesture(
        DragGesture(minimumDistance: 14)
          .onChanged { drag in
            let (across, down) = (-drag.translation.width, abs(drag.translation.height))
            guard pull > 0 || across > down * 1.5 else { return }
            let reach = TimeColumn.width
            let far = max(0, across)
            pull = far <= reach ? far : reach + (far - reach) * 0.15
          }
          .onEnded { _ in withAnimation(.snappy(duration: 0.3)) { pull = 0 } }
      )
  }
}

private struct TimeColumn: ViewModifier {
  static let width: CGFloat = 76
  /// The feed's own margin, which the time sits beyond until it is pulled in.
  static let margin: CGFloat = 16
  let time: String
  @Environment(\.bulletinTimesPull) private var pull

  func body(content: Content) -> some View {
    let shown = min(pull / Self.width, 1)
    content
      .offset(x: -pull)
      .overlay(alignment: .trailing) {
        Text(time.replacing(" · ", with: "\n"))
          .font(.caption)
          .foregroundStyle(Color.ink2)
          .multilineTextAlignment(.trailing)
          .frame(width: Self.width, alignment: .trailing)
          .offset(x: (Self.width + Self.margin) * (1 - shown) - max(0, pull - Self.width))
      }
  }
}
