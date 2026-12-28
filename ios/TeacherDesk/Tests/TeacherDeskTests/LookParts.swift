import AppKit
import Foundation

/// What a picture of a window can't be asked: each named thing in it, by role and place, kept beside the picture. The
/// boards that lay the web and the Mac side by side read it (scripts/look/compare.mjs, docs/design.md).
@MainActor
struct LookParts: Encodable {
  struct Part: Encodable {
    let role, name: String
    let x, y, w, h: Double
  }

  let width, height: Double
  let parts: [Part]

  init(_ window: NSWindow) {
    let view = window.contentView ?? NSView()
    let all = window.convertToScreen(view.convert(view.bounds, to: nil))
    (width, height) = (all.width, all.height)
    let spoken = SpokenWindow(reading: window)
    parts = spoken.parts(of: window).compactMap { part in
      guard let role = Self.role(part), let name = Self.name(part, role),
        let box = (part.value(forKey: "accessibilityFrame") as? NSValue)?.rectValue, box.width > 1, box.height > 1
      else { return nil }
      return Part(
        role: role, name: name, x: Self.tidy(box.minX - all.minX), y: Self.tidy(all.maxY - box.maxY),
        w: Self.tidy(box.width), h: Self.tidy(box.height))
    }
  }

  func write(to file: URL) throws { try JSONEncoder().encode(self).write(to: file) }

  private static func role(_ part: NSObject) -> String? {
    if SpokenWindow.asked(part, "accessibilitySubrole") as? String == "AXSwitch" { return "switch" }
    let said = SpokenWindow.asked(part, "accessibilityRole") as? String ?? ""
    return [
      "AXButton": "button", "AXDisclosureTriangle": "button", "AXLink": "link", "AXPopUpButton": "menu",
      "AXMenuButton": "menu", "AXTextField": "field", "AXTextArea": "field", "AXComboBox": "field",
      "AXCheckBox": "checkbox", "AXRadioButton": "radio", "AXMenuItem": "menuitem", "AXHeading": "heading",
      "AXStaticText": "text",
    ][said]
  }

  private static func name(_ part: NSObject, _ role: String) -> String? {
    let last = role == "text" ? "accessibilityValue" : "accessibilityPlaceholderValue"
    return ["accessibilityLabel", "accessibilityTitle", last].lazy
      .compactMap { SpokenWindow.asked(part, $0) as? String }.first { !$0.isEmpty }
  }

  private static func tidy(_ number: Double) -> Double { (number * 10).rounded() / 10 }
}
