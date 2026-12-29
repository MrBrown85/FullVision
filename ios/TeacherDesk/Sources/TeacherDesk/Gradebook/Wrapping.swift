import SwiftUI

/// Lays its parts side by side, and starts a new line when the next won't fit. It moves its
/// parts and never makes them again, so a box being typed in keeps the keyboard.
struct Wrapping: Layout {
  let across: CGFloat
  let down: CGFloat
  /// The last part has the rest of its line, and the lines take all the width there is.
  var fillsLast = false

  /// Every part's own size, and where they go at the width last asked about. SwiftUI makes it again when a part changes.
  struct Cache {
    let sizes: [CGSize]
    var width: CGFloat?
    var boxes: [CGRect] = []
  }

  func makeCache(subviews: Subviews) -> Cache { Cache(sizes: subviews.map { $0.sizeThatFits(.unspecified) }) }

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout Cache) -> CGSize {
    let lines = placed(&cache, in: proposal.width ?? .infinity)
    let wide = lines.map(\.maxX).max() ?? 0
    let all = proposal.width.flatMap { fillsLast && $0.isFinite ? $0 : nil } ?? wide
    return CGSize(width: max(wide, all), height: lines.map(\.maxY).max() ?? 0)
  }

  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout Cache) {
    for (part, box) in zip(subviews, placed(&cache, in: bounds.width)) {
      let isFilling = fillsLast && part == subviews.last
      part.place(
        at: CGPoint(x: bounds.minX + box.minX, y: bounds.minY + box.minY),
        proposal: isFilling ? ProposedViewSize(width: bounds.width - box.minX, height: nil) : .unspecified)
    }
  }

  private func placed(_ cache: inout Cache, in width: CGFloat) -> [CGRect] {
    if cache.width == width { return cache.boxes }
    var at = CGPoint.zero
    var tall: CGFloat = 0
    let boxes = cache.sizes.map { size in
      if at.x > 0, at.x + size.width > width { (at, tall) = (CGPoint(x: 0, y: at.y + tall + down), 0) }
      defer { (at.x, tall) = (at.x + size.width + across, max(tall, size.height)) }
      return CGRect(origin: at, size: size)
    }
    (cache.width, cache.boxes) = (width, boxes)
    return boxes
  }
}
