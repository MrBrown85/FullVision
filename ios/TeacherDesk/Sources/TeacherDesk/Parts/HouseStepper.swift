import SwiftUI

/// − and + at the sides of a number, which can be typed too when `middle` is a box (ui/Stepper.tsx). Held down, a step
/// goes on, and VoiceOver has the system's own.
struct HouseStepper<Middle: View>: View {
  let name: String
  var isLeast = false
  let more: () -> Void
  let less: () -> Void
  @ViewBuilder let middle: Middle

  @Environment(\.isEnabled) private var isEnabled
  @Environment(\.controlSize) private var size

  var body: some View {
    // `.controlSize(.large)` is a form's: 40 high, as its other boxes.
    let isLarge = size == .large
    let shape = RoundedRectangle(cornerRadius: isLarge ? 10 : Look.radiusSm)
    HStack(spacing: 0) {
      StepPress(sign: "minus", does: less).disabled(isLeast)
        .accessibilityRepresentation {
          Stepper(name, onIncrement: more, onDecrement: { if !isLeast { less() } })
        }
      if Middle.self != EmptyView.self {
        Look.border.frame(width: 1)
        middle
          .textFieldStyle(.plain)
          .multilineTextAlignment(.center)
          .font(.system(size: isLarge ? Look.textMd : Look.textBase))
          .foregroundStyle(Look.text)
          .padding(.horizontal, Look.space1)
          .frame(maxHeight: .infinity)
          .background(Look.surface)
      }
      Look.border.frame(width: 1)
      StepPress(sign: "plus", does: more).accessibilityHidden(true)
    }
    .frame(height: isLarge ? 40 : Look.controlH)
    .clipShape(shape)
    .overlay { shape.strokeBorder(Look.border).allowsHitTesting(false) }
    .fixedSize(horizontal: true, vertical: true)
    .compositingGroup()
    .opacity(isEnabled ? 1 : 0.45)
    .onKeyPress(.upArrow) {
      more()
      return .handled
    }
    .onKeyPress(.downArrow) {
      if !isLeast { less() }
      return .handled
    }
  }
}

extension HouseStepper where Middle == EmptyView {
  init(_ name: String, onIncrement more: @escaping () -> Void, onDecrement less: @escaping () -> Void) {
    self.init(name: name, more: more, less: less) {}
  }
}

private struct StepPress: View {
  let sign: String
  let does: () -> Void
  @State private var isOver = false
  @Environment(\.isEnabled) private var isEnabled
  @Environment(\.controlSize) private var size

  var body: some View {
    Button(action: does) {
      Image(systemName: sign)
        .font(.system(size: 11, weight: .medium))
        .foregroundStyle(isEnabled ? Look.text : Look.text3)
        .frame(width: size == .large ? 36 : 32)
        .frame(maxHeight: .infinity)
        .background(isOver && isEnabled ? Look.surface2 : Look.bg)
        .contentShape(.rect)
    }
    .buttonStyle(.bare)
    .buttonRepeatBehavior(.enabled)
    .onHover { isOver = $0 }
  }
}
