import PencilKit
import SwiftUI

/// The page under Apple's drawing canvas, with the ticks, crosses and notes over it. One finger draws; two move and zoom.
struct PageCanvas: UIViewRepresentable {
  let work: MarkUp
  let image: UIImage

  func makeUIView(context: Context) -> CanvasView { CanvasView(work: work, image: image) }
  func updateUIView(_ view: CanvasView, context: Context) { view.show(work) }
  static func dismantleUIView(_ view: CanvasView, coordinator: ()) { view.close() }
}

final class CanvasView: PKCanvasView, PKCanvasViewDelegate {
  private let work: MarkUp
  private let sheet: UIImageView
  private let size: CGSize
  private var picker: PKToolPicker?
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
    drawing = PageDrawing(picture: image.size).drawing(work.marks)
    delegate = self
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
      showTools()
    }
    place()
  }

  func scrollViewDidZoom(_ scrollView: UIScrollView) { place() }
  func canvasViewDrawingDidChange(_ canvasView: PKCanvasView) { work.drew() }

  private func place() {
    sheet.frame = CGRect(x: 0, y: 0, width: size.width * zoomScale, height: size.height * zoomScale)
    sendSubviewToBack(sheet)
    for sign in work.signs {
      pins[sign.id]?.center = CGPoint(x: (sign.x ?? 0) * sheet.bounds.width, y: (sign.y ?? 0) * sheet.bounds.height)
    }
  }

  // MARK: The tools

  /// Apple's tool picker: a pen, a highlighter, a tick, a cross, a note, the eraser and the lasso, in the colour chosen.
  private func showTools() {
    let picker = PKToolPicker(toolItems: MarkUp.Tool.allCases.map { $0.item(work.color) })
    (picker.showsDrawingPolicyControls, picker.overrideUserInterfaceStyle) = (false, .light)
    picker.selectedToolItemIdentifier = work.tool.rawValue
    picker.accessoryItem = UIBarButtonItem(
      title: "Colour", image: UIImage(systemName: "circle.fill")?.withTintColor(PageDrawing.color(work.color), renderingMode: .alwaysOriginal),
      menu: UIMenu(
        title: "Colour",
        children: WorkMark.Ink.allCases.map { ink in
          UIAction(title: ink.rawValue.capitalized, state: ink == work.color ? .on : .off) { [weak self] _ in
            self?.work.color = ink
            self?.showTools()
          }
        }))
    self.picker?.setVisible(false, forFirstResponder: self)
    self.picker?.removeObserver(self)
    picker.addObserver(self)
    picker.setVisible(true, forFirstResponder: self)
    self.picker = picker
    becomeFirstResponder()
    use(work.tool)
  }

  override func toolPickerSelectedToolItemDidChange(_ toolPicker: PKToolPicker) {
    if let tool = MarkUp.Tool(rawValue: toolPicker.selectedToolItemIdentifier) { use(tool) }
  }

  private func use(_ tool: MarkUp.Tool) {
    work.tool = tool
    if let drawn = tool.tool(work.color) { self.tool = drawn }
    let stamps = tool.tool(work.color) == nil
    (drawingGestureRecognizer.isEnabled, tap.isEnabled) = (!stamps, stamps)
  }

  @objc private func tapped() {
    let at = tap.location(in: sheet)
    guard sheet.bounds.contains(at) else { return }
    work.stamp(x: at.x / sheet.bounds.width, y: at.y / sheet.bounds.height)
  }

  // MARK: Ticks, crosses and notes

  func show(_ work: MarkUp) {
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
    let color = PageDrawing.color(sign.color ?? (sign.type == .tick ? .green : .red))
    let name = sign.type == .tick ? "checkmark" : sign.type == .cross ? "xmark" : "\(number).circle.fill"
    pin.setImage(
      UIImage(systemName: name, withConfiguration: UIImage.SymbolConfiguration(pointSize: 24, weight: .heavy)), for: .normal)
    pin.tintColor = color
    pin.accessibilityLabel =
      sign.type == .note ? "Note \(number): \(sign.text ?? "")" : sign.type == .tick ? "Tick" : "Cross"
    pin.accessibilityHint = sign.type == .note ? "Edits the note" : "Takes it off"
  }

  func close() {
    picker?.setVisible(false, forFirstResponder: self)
    resignFirstResponder()
  }
}
