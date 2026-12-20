import SwiftUI

/// A message's bubble as Messages draws it: round corners, and a tail at the bottom on the sender's side. `mine` puts
/// the tail on the right. The tail stands 5 points out from the bubble, so the side with it needs 5 more padding.
public struct MessageShape: Shape {
  let mine: Bool

  public init(mine: Bool) { self.mine = mine }

  public func path(in rect: CGRect) -> Path {
    let (w, h) = (rect.width, rect.height)
    let r = min(18, h / 2, (w - 5) / 2)
    var p = Path()
    // Drawn with the tail on the right, then turned round for the other side.
    p.move(to: CGPoint(x: w - 5 - r, y: h))
    p.addLine(to: CGPoint(x: r, y: h))
    p.addQuadCurve(to: CGPoint(x: 0, y: h - r), control: CGPoint(x: 0, y: h))
    p.addLine(to: CGPoint(x: 0, y: r))
    p.addQuadCurve(to: CGPoint(x: r, y: 0), control: .zero)
    p.addLine(to: CGPoint(x: w - 5 - r, y: 0))
    p.addQuadCurve(to: CGPoint(x: w - 5, y: r), control: CGPoint(x: w - 5, y: 0))
    p.addLine(to: CGPoint(x: w - 5, y: h - 16))
    p.addCurve(
      to: CGPoint(x: w + 1, y: h), control1: CGPoint(x: w - 5, y: h - 5), control2: CGPoint(x: w - 2, y: h - 1))
    p.addCurve(
      to: CGPoint(x: w - 14, y: h - 3), control1: CGPoint(x: w - 4, y: h + 1), control2: CGPoint(x: w - 10, y: h - 1)
    )
    p.addCurve(
      to: CGPoint(x: w - 5 - r, y: h), control1: CGPoint(x: w - 16, y: h - 0.5), control2: CGPoint(x: w - 19, y: h))
    p.closeSubpath()
    let turned = mine ? p : p.applying(CGAffineTransform(scaleX: -1, y: 1).translatedBy(x: -w, y: 0))
    return turned.offsetBy(dx: rect.minX, dy: rect.minY)
  }
}
