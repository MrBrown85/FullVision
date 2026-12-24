import AppKit
import TeacherKit

/// One page of a student's work: its picture at the size it is laid out at, turned inside its sheet, with the teacher's
/// marks over it. A place on it is a share of the page, so a mark is where it was put at any zoom and any turn.
final class SheetView: NSView {
  let page: Door.PageId
  private(set) var picture: NSImage?
  /// The page itself, turned about its middle.
  private let paper = CALayer()
  private let drawn = CALayer()
  /// The marks are drawn this wide, and stretched with the page.
  private static let wide = 1000.0
  private var marks: [Rules.DrawnMark] = []
  /// Its height over its width, not turned.
  private(set) var tall = 11 / 8.5
  /// In Side by Side a press opens it.
  var opens: (() -> Void)? { didSet { setAccessibilityRole(opens == nil ? .image : .button) } }

  init(page: Rules.ShownPage) {
    self.page = page.id
    super.init(frame: .zero)
    // Its layers are its own, measured from the top as the page is.
    let sheet = CALayer()
    sheet.isGeometryFlipped = true
    (sheet.shadowOpacity, sheet.shadowRadius) = (0.16, 6)
    (paper.contentsGravity, paper.masksToBounds) = (.resize, true)
    (paper.minificationFilter, paper.shouldRasterize) = (.trilinear, false)
    (drawn.anchorPoint, drawn.position) = (.zero, .zero)
    paper.addSublayer(drawn)
    sheet.addSublayer(paper)
    (layer, wantsLayer) = (sheet, true)
    setAccessibilityElement(true)
    setAccessibilityRole(.image)
    setAccessibilityLabel(page.name)
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) { nil }

  override var isFlipped: Bool { true }

  override func viewDidChangeEffectiveAppearance() {
    super.viewDidChangeEffectiveAppearance()
    colour()
  }

  private func colour() {
    effectiveAppearance.performAsCurrentDrawingAppearance {
      paper.backgroundColor = picture == nil ? NSColor(Look.surface2).cgColor : NSColor.white.cgColor
    }
  }

  override func accessibilityPerformPress() -> Bool {
    opens?()
    return opens != nil
  }

  func show(_ picture: NSImage?) {
    guard picture !== self.picture else { return }
    self.picture = picture
    Self.atOnce {
      paper.contents = picture?.cgImage(forProposedRect: nil, context: nil, hints: nil)
      colour()
    }
  }

  /// `turn`: in degrees, clockwise.
  func lay(in frame: NSRect, page size: CGSize, turn: Double) {
    if self.frame != frame { self.frame = frame }
    tall = size.width > 0 ? size.height / size.width : tall
    Self.atOnce {
      layer?.shadowPath = CGPath(rect: CGRect(origin: .zero, size: frame.size), transform: nil)
      paper.setAffineTransform(.identity)
      paper.bounds = CGRect(origin: .zero, size: size)
      paper.position = CGPoint(x: frame.width / 2, y: frame.height / 2)
      paper.setAffineTransform(CGAffineTransform(rotationAngle: turn * .pi / 180))
      drawn.bounds = CGRect(x: 0, y: 0, width: Self.wide, height: Self.wide * tall)
      let scale = size.width / Self.wide
      drawn.setAffineTransform(CGAffineTransform(scaleX: scale, y: scale))
      drawMarks()
    }
  }

  /// Where on the page a place in the window is.
  func place(of point: NSPoint) -> Door.PagePoint {
    let here = convert(point, from: nil)
    let at = paper.convert(CGPoint(x: here.x, y: here.y), from: layer)
    let share = { (from: CGFloat, whole: CGFloat) in Double(min(1, max(0, from / max(1, whole)))) }
    return Door.PagePoint(x: share(at.x, paper.bounds.width), y: share(at.y, paper.bounds.height))
  }

  /// Where on the sheet a place on the page is.
  func point(of place: Door.PagePoint) -> NSPoint {
    let at = CGPoint(x: place.x * paper.bounds.width, y: place.y * paper.bounds.height)
    return layer.map { paper.convert(at, to: $0) } ?? .zero
  }

  func draw(_ marks: [Rules.DrawnMark]) {
    guard marks != self.marks else { return }
    self.marks = marks
    Self.atOnce { drawMarks() }
  }

  private var drawnAt: (marks: [Rules.DrawnMark], tall: Double) = ([], 0)

  /// As shared/markup-draw.ts draws them, for the student and in print.
  private func drawMarks() {
    guard drawnAt.marks != marks || drawnAt.tall != tall else { return }
    drawnAt = (marks, tall)
    drawn.sublayers = marks.map { mark in
      let shape = CAShapeLayer()
      let colour = NSColor(Look.colour(mark.colour)).cgColor
      (shape.fillColor, shape.strokeColor, shape.path) = (nil, colour, path(mark))
      (shape.lineCap, shape.lineJoin) = (.round, .round)
      switch mark.kind {
      case .pen, .highlight: shape.lineWidth = mark.size * Self.wide
      case .tick, .cross: shape.lineWidth = mark.size * Self.wide * 0.28
      }
      // The whole line is one strength, where it crosses itself too.
      shape.opacity = mark.kind == .highlight ? 0.35 : 1
      shape.contentsScale = 2
      return shape
    }
  }

  private func path(_ mark: Rules.DrawnMark) -> CGPath {
    let path = CGMutablePath()
    let places = mark.points.map { CGPoint(x: $0.x * Self.wide, y: $0.y * Self.wide * tall) }
    guard let first = places.first else { return path }
    let size = mark.size * Self.wide
    let to = { (across: Double, down: Double) in CGPoint(x: first.x + size * across, y: first.y + size * down) }
    switch mark.kind {
    case .pen, .highlight:
      // A press with no drag is a dot.
      path.addLines(between: places.count == 1 ? [first, first] : places)
    case .tick: path.addLines(between: [to(-1, 0), to(-0.3, 0.7), to(1, -0.8)])
    case .cross:
      path.addLines(between: [to(-0.8, -0.8), to(0.8, 0.8)])
      path.move(to: to(0.8, -0.8))
      path.addLine(to: to(-0.8, 0.8))
    }
    return path
  }

  /// Without the layers' own easing: the work eases them all together.
  private static func atOnce(_ change: () -> Void) {
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    change()
    CATransaction.commit()
  }
}
