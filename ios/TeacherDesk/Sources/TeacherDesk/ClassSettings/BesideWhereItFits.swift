import SwiftUI

/// Two parts beside each other where there is room, and one under the other where there isn't. It is known as they are
/// laid out, so a tab never opens one way and turns to the other.
struct BesideWhereItFits: Layout {
  /// The least room for both.
  let from: CGFloat
  /// How wide the second is then.
  let side: CGFloat
  let gap = Look.space4

  private func widths(_ room: CGFloat) -> (first: CGFloat, second: CGFloat) {
    room > from ? (room - side - gap, side) : (room, room)
  }

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let room = proposal.width ?? from
    let (first, second) = widths(room)
    let one = subviews[0].sizeThatFits(.init(width: first, height: nil)).height
    let other = subviews[1].sizeThatFits(.init(width: second, height: nil)).height
    return CGSize(width: room, height: room > from ? max(one, other) : one + gap + other)
  }

  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
    let (first, second) = widths(bounds.width)
    subviews[0].place(at: bounds.origin, proposal: .init(width: first, height: nil))
    let below = subviews[0].sizeThatFits(.init(width: first, height: nil)).height + gap
    let at =
      bounds.width > from
      ? CGPoint(x: bounds.minX + first + gap, y: bounds.minY) : CGPoint(x: bounds.minX, y: bounds.minY + below)
    subviews[1].place(at: at, proposal: .init(width: second, height: nil))
  }
}
