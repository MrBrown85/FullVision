import AppKit
import SwiftUI
import TeacherKit

/// The work's pages in a scroll view of the Mac's own: a zoom keeps the spot the teacher is looking at where it is, and
/// the pointer moves the work, as Preview's hand does.
final class WorkScroll: NSScrollView {
  /// A spot on one part of the work, by how far across and down it, and where it stays in the window.
  private struct Spot {
    let part: NSView
    let (across, down): (CGFloat, CGFloat)
    /// From the pane's top left. Nil for its middle.
    let at: NSPoint?
  }

  let look: WorkLook
  let sheets: WorkDocument
  /// A page opened from Side by Side goes to the top once it is wide.
  var opens: Door.PageId?
  private var spot: Spot?
  /// How big the pane was when the work was last put in it: its middle then is the spot the teacher was looking at.
  private var laidIn = NSSize.zero
  private var gliding: Timer?
  /// The work has been put at its top, in the middle, for the student it is of.
  private var hasBegun = false
  /// Where it was put as it opened. Work nobody has moved stays at its top.
  private var rest = NSPoint.zero
  private var wheel = (sum: 0.0, seen: Date.distantPast, free: Date.distantPast)
  private var spread = 1.0

  init(_ look: WorkLook, _ sheets: WorkDocument) {
    (self.look, self.sheets) = (look, sheets)
    super.init(frame: .zero)
    (documentView, drawsBackground) = (sheets, false)
    (hasVerticalScroller, hasHorizontalScroller, autohidesScrollers) = (true, true, true)
    (scrollerStyle, usesPredominantAxisScrolling) = (.overlay, false)
    setAccessibilityLabel(Rules.GraderLabels.studentWork)
    look.scroll = self
    sheets.pane = self
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) { nil }

  /// Whether a box in it has the keyboard: a note or a comment being written.
  var isWriting: Bool {
    guard let text = window?.firstResponder as? NSTextView, text.isDescendant(of: self) else { return false }
    return text.isEditable
  }

  // MARK: Layout

  /// Another student's work: it opens at its top.
  func beginAgain() {
    stopGliding()
    (spot, hasBegun, opens) = (nil, false, nil)
  }

  /// The next student's work fades in where it is.
  func fadeIn() {
    guard !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion else { return }
    // It is there whatever becomes of the fade: the first student's had none to run, and stayed out of sight.
    let fade = CABasicAnimation(keyPath: "opacity")
    (fade.fromValue, fade.toValue, fade.duration) = (0, 1, Look.motionFast)
    layer?.add(fade, forKey: "fade")
  }

  /// Lays the work out as the rules now say.
  func arrange(glides: Bool) {
    guard let laid = look.laid else { return }
    let to = sheets.plan(laid)
    defer { laidIn = contentView.bounds.size }
    guard hasBegun else {
      sheets.apply(to)
      hasBegun = true
      go(to: NSPoint(x: laid.spare.width, y: laid.spare.height))
      rest = contentView.bounds.origin
      return
    }
    if spot == nil {
      if contentView.bounds.origin == rest, gliding == nil {
        sheets.apply(to)
        go(to: NSPoint(x: laid.spare.width, y: laid.spare.height))
        rest = contentView.bounds.origin
        return
      }
      hold(at: nil, glides: false)
    }
    let isCalm = NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
    guard glides, !isCalm, window != nil else {
      // A glide under way goes on to where the work now belongs.
      if gliding != nil { return glide(to: to) }
      sheets.apply(to)
      return settle()
    }
    glide(to: to)
  }

  private static let glide = 0.18

  private func glide(to: WorkDocument.Plan) {
    gliding?.invalidate()
    let (from, start) = (sheets.now, Date())
    let timer = Timer(timeInterval: 1 / 120, repeats: true) { [weak self] _ in
      MainActor.assumeIsolated {
        guard let self else { return }
        let share = min(1, Date().timeIntervalSince(start) / Self.glide)
        // Eased out, as the web's is.
        self.sheets.apply(share == 1 ? to : to.eased(from: from, 1 - pow(1 - share, 3)))
        if share == 1 {
          self.stopGliding()
          self.settle()
        } else {
          self.putBack()
        }
      }
    }
    RunLoop.main.add(timer, forMode: .common)
    gliding = timer
  }

  private func stopGliding() {
    gliding?.invalidate()
    gliding = nil
  }

  private func settle() {
    putBack()
    spot = nil
    guard let page = opens, let sheet = sheets.sheet(page) else { return }
    opens = nil
    go(to: NSPoint(x: contentView.bounds.minX, y: sheet.frame.minY - sheets.top))
  }

  /// Keeps this spot where it is as the work changes size. A zoom pressed before the last has landed keeps that one's, or
  /// three quick presses would drift.
  func hold(at window: NSPoint?, glides: Bool) {
    if gliding != nil, window == nil, spot?.at == nil, spot != nil { return }
    let bounds = contentView.bounds
    let pointed = window.map { contentView.convert($0, from: nil) }
    let was = laidIn == .zero ? bounds.size : laidIn
    let looked = pointed ?? NSPoint(x: bounds.minX + was.width / 2, y: bounds.minY + was.height / 2)
    guard let part = sheets.part(nearest: looked) else { return spot = nil }
    let frame = part.frame
    spot = Spot(
      part: part, across: (looked.x - frame.minX) / max(1, frame.width),
      down: (looked.y - frame.minY) / max(1, frame.height),
      at: pointed.map { NSPoint(x: $0.x - bounds.minX, y: $0.y - bounds.minY) })
  }

  private func putBack() {
    guard let spot, spot.part.superview != nil else { return }
    let (bounds, frame) = (contentView.bounds, spot.part.frame)
    let at = spot.at ?? NSPoint(x: bounds.width / 2, y: bounds.height / 2)
    go(to: NSPoint(x: frame.minX + spot.across * frame.width - at.x, y: frame.minY + spot.down * frame.height - at.y))
  }

  private func go(to point: NSPoint) {
    let bounds = NSRect(origin: point, size: contentView.bounds.size)
    contentView.scroll(to: contentView.constrainBoundsRect(bounds).origin)
    reflectScrolledClipView(contentView)
  }

  func move(from: NSPoint, by moved: NSSize) { go(to: NSPoint(x: from.x - moved.width, y: from.y - moved.height)) }

  /// The page nearest the middle, which Rotate turns.
  var pageInView: Door.PageId? {
    let bounds = contentView.bounds
    return sheets.nearest(sheets.pages, to: NSPoint(x: bounds.midX, y: bounds.midY)).map(\.page)
  }

  func drawMarks() { sheets.drawMarks() }
  func changesTool() {
    window?.invalidateCursorRects(for: sheets)
    sheets.showTools()
  }

  // MARK: Zoom

  /// The fingers' spread, or this much of the wheel, is one step of + or −.
  private static let (pinch, notch) = (1.25, 50.0)
  /// A step's glide, before the next.
  private static let wait = 0.26

  override func scrollWheel(with event: NSEvent) {
    guard event.modifierFlags.contains(.command) || event.modifierFlags.contains(.control) else {
      return super.scrollWheel(with: event)
    }
    let down = event.scrollingDeltaY * (event.hasPreciseScrollingDeltas ? 1 : 16)
    if Date.now.timeIntervalSince(wheel.seen) > 0.3 || down * wheel.sum < 0 || .now < wheel.free { wheel.sum = 0 }
    wheel.seen = .now
    guard .now >= wheel.free else { return }
    wheel.sum += down
    guard abs(wheel.sum) >= Self.notch else { return }
    step(isIn: wheel.sum > 0, event)
    wheel.sum = 0
  }

  override func magnify(with event: NSEvent) {
    if event.phase == .began { spread = 1 }
    spread *= 1 + event.magnification
    guard .now >= wheel.free, spread >= Self.pinch || spread <= 1 / Self.pinch else { return }
    step(isIn: spread > 1, event)
    spread = 1
  }

  private func step(isIn: Bool, _ event: NSEvent) {
    wheel.free = .now + Self.wait
    look.zoom(isIn: isIn, about: event.locationInWindow)
  }

  // MARK: Keys

  /// ↑ and ↓ move it, and Shift with ← and → moves it sideways: by themselves they change the student.
  func press(_ event: NSEvent) -> Bool {
    let from = contentView.bounds.origin
    let page = contentView.bounds.height - 40
    let hasShift = event.modifierFlags.contains(.shift)
    let by: NSSize
    switch event.specialKey {
    case .upArrow: by = NSSize(width: 0, height: 40)
    case .downArrow: by = NSSize(width: 0, height: -40)
    case .pageUp: by = NSSize(width: 0, height: page)
    case .pageDown: by = NSSize(width: 0, height: -page)
    case .leftArrow where hasShift: by = NSSize(width: 40, height: 0)
    case .rightArrow where hasShift: by = NSSize(width: -40, height: 0)
    default: return false
    }
    move(from: from, by: by)
    return true
  }
}
