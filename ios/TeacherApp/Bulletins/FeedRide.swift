import SwiftUI

/// Moves the feed as Messages does: the bubbles ride up on the keyboard with the box, and make room for a new one
/// together. A scroll view held at its end goes to its new place at once, or a moment late, when the room or the feed
/// changes size; so while it rides, the feed is drawn where it should be, wherever the scroll view has it.
@Animatable
struct FeedRide: ViewModifier {
  /// Where the top of the feed is drawn on the screen.
  var top: CGFloat
  @AnimatableIgnored var riding: Bool

  func body(content: Content) -> some View {
    content.visualEffect { [top, riding] feed, place in
      feed.offset(y: riding ? top - place.frame(in: .global).minY : 0)
    }
  }

  /// The curve iOS moves its keyboard by.
  static let keyboard = Animation.interpolatingSpring(mass: 3, stiffness: 1000, damping: 500)
}
