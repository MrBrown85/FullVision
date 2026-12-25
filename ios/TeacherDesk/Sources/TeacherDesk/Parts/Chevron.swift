import AppKit
import SwiftUI

/// The arrow of something that opens: it turns down as it does. A layer of its own turns it, so it goes on turning while
/// the page is being built.
struct Chevron: View {
  let isOpen: Bool
  var ink = Look.text

  var body: some View {
    Arrow(isOpen: isOpen, ink: NSColor(ink)).frame(width: 12, height: 12).accessibilityHidden(true)
  }

  private struct Arrow: NSViewRepresentable {
    let isOpen: Bool
    let ink: NSColor
    @Environment(\.accessibilityReduceMotion) private var isStill

    func makeNSView(context: Context) -> Face { Face(isOpen: isOpen) }

    func updateNSView(_ face: Face, context: Context) {
      face.ink = ink
      face.turn(open: isOpen, isStill: isStill)
    }
  }

  private final class Face: NSView {
    var ink = NSColor.labelColor { didSet { if ink != oldValue { needsDisplay = true } } }
    private let line = CAShapeLayer()
    private var isOpen: Bool

    init(isOpen: Bool) {
      self.isOpen = isOpen
      super.init(frame: .zero)
      wantsLayer = true
      let path = CGMutablePath()
      path.addLines(between: [CGPoint(x: 1.5, y: 8), CGPoint(x: 6, y: 3.5), CGPoint(x: 10.5, y: 8)])
      (line.path, line.bounds) = (path, CGRect(x: 0, y: 0, width: 12, height: 12))
      (line.fillColor, line.lineWidth, line.lineCap, line.lineJoin) = (nil, 1.6, .round, .round)
      line.transform = Self.turned(isOpen)
      layer?.addSublayer(line)
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { nil }

    override var wantsUpdateLayer: Bool { true }
    override func hitTest(_ point: NSPoint) -> NSView? { nil }

    override func updateLayer() {
      effectiveAppearance.performAsCurrentDrawingAppearance { line.strokeColor = ink.cgColor }
      line.contentsScale = window?.backingScaleFactor ?? 2
    }

    override func layout() {
      super.layout()
      CATransaction.begin()
      CATransaction.setDisableActions(true)
      line.position = CGPoint(x: bounds.midX, y: bounds.midY)
      CATransaction.commit()
    }

    override func viewDidChangeEffectiveAppearance() {
      super.viewDidChangeEffectiveAppearance()
      needsDisplay = true
    }

    func turn(open: Bool, isStill: Bool) {
      guard open != isOpen else { return }
      isOpen = open
      let from = line.presentation()?.value(forKeyPath: Self.key) ?? (open ? CGFloat.pi / 2 : 0)
      CATransaction.begin()
      CATransaction.setDisableActions(true)
      line.transform = Self.turned(open)
      if !isStill {
        let turning = CABasicAnimation(keyPath: Self.key)
        (turning.fromValue, turning.toValue) = (from, open ? 0 : CGFloat.pi / 2)
        turning.duration = Look.durationMicro
        turning.timingFunction = CAMediaTimingFunction(name: .easeOut)
        line.add(turning, forKey: "turn")
      }
      CATransaction.commit()
      // On its way before the page starts to be built.
      CATransaction.flush()
    }

    private static let key = "transform.rotation.z"
    private static func turned(_ isOpen: Bool) -> CATransform3D {
      CATransform3DMakeRotation(isOpen ? 0 : .pi / 2, 0, 0, 1)
    }
  }
}

/// A folder's or a card's in Assignments. It turns at the press, before the page has what is under it, and nothing else is
/// drawn again for that.
struct TurningChevron: View {
  let key: String
  let isOpen: Bool
  let opening: CardOpening
  var ink = Look.text

  var body: some View { Chevron(isOpen: opening.turned[key] ?? isOpen, ink: ink) }
}
