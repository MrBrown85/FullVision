import AppKit
import SwiftUI

/// Opens and folds something, over a label SwiftUI draws. It is a disclosure triangle to VoiceOver, which says open or
/// closed in the Mac's own words. SwiftUI's own can't be pressed when it only stands in for a button.
struct FoldButton: NSViewRepresentable {
  let name: String
  let isOpen: Bool
  let press: () -> Void
  /// What else can be done with it, for VoiceOver and Voice Control: the page may draw its buttons only under the pointer.
  var acts: [Act] = []

  struct Act {
    let name: String
    let press: @MainActor () -> Void
  }

  func makeNSView(context: Context) -> Button { Button() }

  func updateNSView(_ button: Button, context: Context) {
    button.press = press
    button.state = isOpen ? .on : .off
    // VoiceOver reads a button's cell.
    button.cell?.setAccessibilityLabel(name)
    button.cell?.setAccessibilityDisclosed(isOpen)
    button.cell?.setAccessibilityCustomActions(
      acts.map { act in
        NSAccessibilityCustomAction(name: act.name) {
          MainActor.assumeIsolated { act.press() }
          return true
        }
      })
  }

  final class Button: NSButton {
    var press: () -> Void = {}

    init() {
      super.init(frame: .zero)
      setButtonType(.onOff)
      (title, isTransparent) = ("", true)
      cell?.setAccessibilityRole(.disclosureTriangle)
      (target, action) = (self, #selector(fold))
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { nil }

    @objc private func fold() { press() }

    override static var cellClass: AnyClass? {
      get { Cell.self }
      set {}
    }
  }

  /// VoiceOver presses a button's cell. AppKit's own press holds the app up while it shows it.
  private final class Cell: NSButtonCell {
    override func accessibilityPerformPress() -> Bool {
      guard let button = controlView as? Button, button.isEnabled else { return false }
      button.press()
      return true
    }
  }
}
