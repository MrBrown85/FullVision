import SwiftUI

/// Google's mark (app/sign-in/google.svg), as its sign-in button must show it.
struct GoogleMark: View {
  /// Each part's colour and outline, on a square of 48: where it starts, then lines (two numbers) and curves (six).
  private static let parts: [(colour: UInt32, outline: [[Double]])] = [
    (
      0xEA4335,
      [
        [24, 9.5],
        [27.54, 9.5, 30.71, 10.72, 33.21, 13.1],
        [40.06, 6.25],
        [35.9, 2.38, 30.47, 0, 24, 0],
        [14.62, 0, 6.51, 5.38, 2.56, 13.22],
        [10.54, 19.41],
        [12.43, 13.72, 17.74, 9.5, 24, 9.5],
      ]
    ),
    (
      0x4285F4,
      [
        [46.98, 24.55],
        [46.98, 22.98, 46.83, 21.46, 46.6, 20],
        [24, 20],
        [24, 29.02],
        [36.94, 29.02],
        [36.36, 31.98, 34.68, 34.5, 32.16, 36.2],
        [39.89, 42.2],
        [44.4, 38.02, 46.98, 31.84, 46.98, 24.55],
      ]
    ),
    (
      0xFBBC05,
      [
        [10.53, 28.59],
        [10.05, 27.14, 9.77, 25.6, 9.77, 24],
        [9.77, 22.4, 10.04, 20.86, 10.53, 19.41],
        [2.55, 13.22],
        [0.92, 16.46, 0, 20.12, 0, 24],
        [0, 27.88, 0.92, 31.54, 2.56, 34.78],
        [10.53, 28.59],
      ]
    ),
    (
      0x34A853,
      [
        [24, 48],
        [30.48, 48, 35.93, 45.87, 39.89, 42.19],
        [32.16, 36.19],
        [30.01, 37.64, 27.24, 38.49, 24, 38.49],
        [17.74, 38.49, 12.43, 34.27, 10.53, 28.58],
        [2.55, 34.77],
        [6.51, 42.62, 14.62, 48, 24, 48],
      ]
    ),
  ]

  var body: some View {
    Canvas { context, size in
      context.scaleBy(x: size.width / 48, y: size.height / 48)
      for part in Self.parts {
        context.fill(Self.path(part.outline), with: .color(Look.colour(part.colour, 1, dark: part.colour, 1)))
      }
    }
  }

  private static func path(_ outline: [[Double]]) -> Path {
    Path { path in
      for (index, step) in outline.enumerated() {
        let points = stride(from: 0, to: step.count, by: 2).map { CGPoint(x: step[$0], y: step[$0 + 1]) }
        if index == 0 {
          path.move(to: points[0])
        } else if points.count == 1 {
          path.addLine(to: points[0])
        } else {
          path.addCurve(to: points[2], control1: points[0], control2: points[1])
        }
      }
      path.closeSubpath()
    }
  }
}
