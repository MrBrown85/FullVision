import PencilKit
import SwiftUI

/// The page under Apple's drawing canvas, with the ticks, crosses and notes over it. One finger draws; two move and zoom.
struct PageCanvas: UIViewRepresentable {
  let work: MarkUp
  let image: UIImage

  /// PencilKit's canvas can't be its own delegate.
  final class Coordinator: NSObject, PKCanvasViewDelegate {
    func scrollViewDidZoom(_ scrollView: UIScrollView) { (scrollView as? CanvasView)?.place() }
    func canvasViewDrawingDidChange(_ canvasView: PKCanvasView) { (canvasView as? CanvasView)?.work.drew() }
  }

  func makeCoordinator() -> Coordinator { Coordinator() }
  func makeUIView(context: Context) -> CanvasView {
    let view = CanvasView(work: work, image: image)
    view.delegate = context.coordinator
    return view
  }
  func updateUIView(_ view: CanvasView, context: Context) { view.show(work) }
}

final class CanvasView: PKCanvasView {
  let work: MarkUp
  private let sheet: UIImageView
  private let size: CGSize
  private var pins: [String: UIButton] = [:]
  private let tap = UITapGestureRecognizer()
  private var fitted = false

  init(work: MarkUp, image: UIImage) {
    self.work = work
    sheet = UIImageView(image: image)
    size = CGSize(width: PageDrawing.width, height: PageDrawing(picture: image.size).height)
    super.init(frame: .zero)
    (isOpaque, backgroundColor, overrideUserInterfaceStyle) = (false, .clear, .light)
    (drawingPolicy, contentSize, contentInsetAdjustmentBehavior) = (.anyInput, size, .always)
    insertSubview(sheet, at: 0)
    (sheet.isAccessibilityElement, sheet.accessibilityLabel) = (true, work.files[work.at].label)
    drawing = PageDrawing(picture: image.size).drawing(work.marks)
    tap.addTarget(self, action: #selector(tapped))
    addGestureRecognizer(tap)
    accessibilityLabel = "The page"
    work.canvas = self
  }
  @available(*, unavailable) required init?(coder: NSCoder) { fatalError("not from a nib") }

  override func layoutSubviews() {
    super.layoutSubviews()
    let wide = bounds.width - adjustedContentInset.left - adjustedContentInset.right
    if !fitted, wide > 0, window != nil {
      fitted = true
      (minimumZoomScale, maximumZoomScale) = (wide / size.width, 5 * wide / size.width)
      zoomScale = minimumZoomScale
      becomeFirstResponder()
    }
    place()
  }

  func place() {
    sheet.frame = CGRect(x: 0, y: 0, width: size.width * zoomScale, height: size.height * zoomScale)
    sendSubviewToBack(sheet)
    for sign in work.signs {
      pins[sign.id]?.center = CGPoint(x: (sign.x ?? 0) * sheet.bounds.width, y: (sign.y ?? 0) * sheet.bounds.height)
    }
  }

  // MARK: The tools

  private func use(_ tool: MarkUp.Tool, _ color: WorkMark.Ink) {
    let drawn = tool.tool(color)
    if let drawn { self.tool = drawn }
    (drawingGestureRecognizer.isEnabled, tap.isEnabled) = (drawn != nil, drawn == nil)
  }

  @objc private func tapped() {
    let at = tap.location(in: sheet)
    guard sheet.bounds.contains(at) else { return }
    work.stamp(x: at.x / sheet.bounds.width, y: at.y / sheet.bounds.height)
  }

  // MARK: Ticks, crosses and notes

  func show(_ work: MarkUp) {
    use(work.tool, work.color)
    for (id, pin) in pins where !work.signs.contains(where: { $0.id == id }) {
      pin.removeFromSuperview()
      pins[id] = nil
    }
    var number = 0
    for sign in work.signs {
      if sign.type == .note { number += 1 }
      let pin = pins[sign.id] ?? newPin(sign)
      look(pin, sign, number)
    }
    place()
  }

  private func newPin(_ sign: WorkMark) -> UIButton {
    let pin = UIButton(type: .system, primaryAction: UIAction { [weak work] _ in work?.press(sign.id) })
    pin.bounds = CGRect(x: 0, y: 0, width: 44, height: 44)
    addSubview(pin)
    pins[sign.id] = pin
    return pin
  }

  private func look(_ pin: UIButton, _ sign: WorkMark, _ number: Int) {
    let color = PageDrawing.color(sign.type == .note ? .red : sign.color ?? (sign.type == .tick ? .green : .red))
    let name = sign.type == .tick ? "checkmark" : sign.type == .cross ? "xmark" : "\(number).circle.fill"
    pin.setImage(
      UIImage(systemName: name, withConfiguration: UIImage.SymbolConfiguration(pointSize: 24, weight: .heavy)),
      for: .normal)
    pin.tintColor = color
    pin.accessibilityLabel =
      sign.type == .note ? "Note \(number): \(sign.text ?? "")" : sign.type == .tick ? "Tick" : "Cross"
    pin.accessibilityHint = sign.type == .note ? "Edits the note" : "Takes it off"
  }
}
