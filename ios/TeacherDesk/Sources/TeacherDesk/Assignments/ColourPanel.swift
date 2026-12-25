import AppKit

/// The Mac's own colour window, for any colour besides those offered (web/ModuleColour.tsx). Each colour picked in it is
/// taken as the pointer lets go.
@MainActor
final class ColourPanel: NSObject {
  static let shared = ColourPanel()
  private var choose: ((String) -> Void)?

  func open(at colour: NSColor?, _ choose: @escaping (String) -> Void) {
    let panel = NSColorPanel.shared
    self.choose = nil  // The colour put in it is no choice.
    (panel.showsAlpha, panel.isContinuous) = (false, false)
    if let colour { panel.color = colour }
    panel.setTarget(self)
    panel.setAction(#selector(picked))
    self.choose = choose
    panel.makeKeyAndOrderFront(nil)
  }

  /// The page it was opened from is left.
  func close() {
    guard choose != nil else { return }
    choose = nil
    NSColorPanel.shared.close()
  }

  @objc private func picked(_ panel: NSColorPanel) {
    guard let solid = panel.color.usingColorSpace(.sRGB) else { return }
    let parts = [solid.redComponent, solid.greenComponent, solid.blueComponent]
    choose?("#" + parts.map { String(format: "%02x", Int(($0 * 255).rounded())) }.joined())
  }
}
