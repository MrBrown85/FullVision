import AppKit
import SwiftUI
import TeacherKit

/// ‹ or ›, grey at the ends. In a run, › on the last student says what comes next, or Finish. SwiftUI draws it, and the
/// press is AppKit's, as in the system's own arrows: the keyboard stays where it was.
struct StepButton: View {
  let step: Rules.GraderStep
  let icon: String
  let hasWords: Bool
  let press: () -> Void
  @State private var isUnder = false
  @State private var isPressed = false

  private var isOn: Bool { step.studentId != nil || step.isFinish }

  var body: some View {
    HStack(spacing: Look.space2) {
      if hasWords { Text(step.label).lineLimit(1).truncationMode(.tail) }
      if !step.isFinish { Image(systemName: icon) }
    }
    .font(.system(size: Look.textSm, weight: .semibold))
    .foregroundStyle(isOn ? Look.text : Look.text3)
    .padding(.horizontal, hasWords ? Look.space3 : 0)
    .frame(minWidth: Look.controlH, maxWidth: hasWords ? 220 : Look.controlH, minHeight: Look.controlH)
    .fixedSize()
    .background(isUnder && isOn ? Look.overlayPressed : Look.dividerSubtle, in: .rect(cornerRadius: 10))
    .opacity(isOn ? isPressed ? 0.7 : 1 : 0.45)
    .animation(Look.easeOut(Look.durationMicro), value: isPressed)
    .accessibilityHidden(true)
    .overlay { Press(name: step.label, isOn: isOn, isPressed: $isPressed, press: press) }
    .onHover { isUnder = $0 }
  }
}

/// The button itself, which draws nothing.
private struct Press: NSViewRepresentable {
  let name: String
  let isOn: Bool
  @Binding var isPressed: Bool
  let press: () -> Void

  func makeNSView(context: Context) -> Button { Button() }

  func updateNSView(_ button: Button, context: Context) {
    (button.press, button.shows) = (press, { isPressed = $0 })
    (button.isEnabled, button.toolTip) = (isOn, name)
    // VoiceOver reads a button's cell.
    button.cell?.setAccessibilityLabel(name)
  }

  final class Button: NSButton {
    var press: () -> Void = {}
    var shows: (Bool) -> Void = { _ in }

    init() {
      super.init(frame: .zero)
      (title, isTransparent) = ("", true)
      (target, action) = (self, #selector(pressed))
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { nil }

    @objc private func pressed() { press() }

    override func highlight(_ flag: Bool) {
      super.highlight(flag)
      shows(flag)
    }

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
