import SwiftUI

/// On or off, drawn as the web draws it. VoiceOver has the system's own under each.
struct DeskToggle: ToggleStyle {
  enum Kind {
    /// 40 × 24, with its name before it (ui/Switch.module.css).
    case track
    /// A square with a tick, and its name after it (`.tick` in ui/FilterPanel.module.css).
    case tick
    /// A button that stays down.
    case press
  }

  let kind: Kind

  func makeBody(configuration: Configuration) -> some View {
    DeskToggleFace(kind: kind, configuration: configuration)
      .accessibilityRepresentation {
        let spoken = Toggle(isOn: configuration.$isOn) { configuration.label }
        switch kind {
        case .track: spoken.toggleStyle(.switch)
        case .tick: spoken.toggleStyle(.checkbox)
        case .press: spoken.toggleStyle(.button)
        }
      }
  }
}

extension ToggleStyle where Self == DeskToggle {
  static var houseSwitch: DeskToggle { DeskToggle(kind: .track) }
  static var houseTick: DeskToggle { DeskToggle(kind: .tick) }
  static var housePress: DeskToggle { DeskToggle(kind: .press) }
}

extension EnvironmentValues {
  /// The ground of a tick that is on.
  @Entry var tickInk = Look.active
}

private struct DeskToggleFace: View {
  let kind: DeskToggle.Kind
  let configuration: ToggleStyleConfiguration

  @Environment(\.labelsVisibility) private var names
  @Environment(\.controlSize) private var size

  private var isOn: Bool { configuration.isOn }

  var body: some View {
    switch kind {
    case .press:
      Button {
        configuration.isOn.toggle()
      } label: {
        configuration.label
      }
      .buttonStyle(StaysDown(isOn: isOn))
    case .track, .tick:
      Button {
        configuration.isOn.toggle()
      } label: {
        HStack(
          alignment: kind == .tick ? .firstTextBaseline : .center,
          spacing: kind == .tick && size == .small ? 6 : Look.space2
        ) {
          if kind == .tick { TickBox(isOn: isOn, isMixed: configuration.isMixed) }
          if names != .hidden { configuration.label }
          if kind == .track { SwitchTrack(isOn: isOn, isSmall: size == .small || size == .mini) }
        }
        .contentShape(.rect)
      }
      .buttonStyle(Quiet())
      .contentShape(.focusEffect, .rect(cornerRadius: kind == .tick ? 6 : Look.radius))
    }
  }

  private struct Quiet: ButtonStyle {
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
      configuration.label.compositingGroup()
        .opacity(isEnabled ? configuration.isPressed ? 0.7 : 1 : 0.5)
        .animation(Look.easeOut(Look.durationMicro), value: configuration.isPressed)
    }
  }
}

private struct SwitchTrack: View {
  let isOn: Bool
  let isSmall: Bool

  var body: some View {
    let (wide, high): (CGFloat, CGFloat) = isSmall ? (32, 20) : (40, 24)
    Capsule()
      .fill(isOn ? Look.active : Look.dividerHeavy)
      .frame(width: wide, height: high)
      .overlay(alignment: isOn ? .trailing : .leading) {
        Circle().fill(Look.onFill).padding(3).frame(width: high, height: high)
      }
  }
}

private struct TickBox: View {
  let isOn: Bool
  let isMixed: Bool
  @Environment(\.tickInk) private var ink
  @Environment(\.controlSize) private var size

  var body: some View {
    // Small is the web's in a rubric's checklist.
    let side: CGFloat = size == .small ? 13 : 16
    let shape = RoundedRectangle(cornerRadius: side == 13 ? 3 : Look.radiusXs)
    ZStack {
      if isOn || isMixed {
        shape.fill(ink)
        Image(systemName: isMixed ? "minus" : "checkmark").font(.system(size: side - 5, weight: .bold))
          .foregroundStyle(Look.onFill)
      } else {
        shape.fill(Look.surface).strokeBorder(Look.text2, lineWidth: side == 13 ? 1 : 1.5)
      }
    }
    .frame(width: side, height: side)
    // Beside the first line of its name, however many there are.
    .alignmentGuide(.firstTextBaseline) { $0[.bottom] - side / 6 }
  }
}

private struct StaysDown: ButtonStyle {
  let isOn: Bool

  func makeBody(configuration: Configuration) -> some View {
    DeskButtonFace(kind: isOn ? .lit : .outline, isPressed: configuration.isPressed) { configuration.label }
  }
}
