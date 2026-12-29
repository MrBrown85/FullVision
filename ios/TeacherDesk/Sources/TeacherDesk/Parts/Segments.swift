import SwiftUI

/// A switch between a few views, with the chosen one raised. Its pill slides to a new choice (ui/Segments.tsx). It is
/// written as SwiftUI's `Picker` is, each choice with its `tag`, and hides its name with `labelsHidden()`.
/// With `buttonSizing(.flexible)` they share the room there is. `controlSize(.small)` is 30 high, and `.mini` 26, for a
/// report part's own choices.
struct Segments<Value: Hashable, Choices: View>: View {
  let name: String
  @Binding var chosen: Value
  /// Goes onto a second line where there is no room for all of it.
  var wraps = false
  @ViewBuilder let choices: Choices

  @Environment(\.labelsVisibility) private var names

  init(
    _ name: String, selection: Binding<Value>, wraps: Bool = false, @ViewBuilder choices: () -> Choices
  ) {
    (self.name, _chosen, self.wraps, self.choices) = (name, selection, wraps, choices())
  }

  var body: some View {
    if names == .hidden || name.isEmpty { track } else { LabeledContent(name) { track } }
  }

  private var track: some View {
    Group(subviews: choices) { choices in
      SegmentTrack(name: name, chosen: $chosen, wraps: wraps, choices: choices)
    }
  }
}

private struct SegmentTrack<Value: Hashable>: View {
  let name: String
  @Binding var chosen: Value
  let wraps: Bool
  let choices: SubviewsCollection

  @Environment(\.isEnabled) private var isEnabled
  @Environment(\.accessibilityReduceMotion) private var isStill

  var body: some View {
    let layout = wraps ? AnyLayout(Wrapping(across: 2, down: 2)) : AnyLayout(HStackLayout(spacing: 2))
    layout {
      ForEach(choices) { choice in
        let value = choice.containerValues.tag(for: Value.self)
        Segment(isOn: value == chosen, choice: choice) { if let value { chosen = value } }
          .anchorPreference(key: PillPlace.self, value: .bounds) { value == chosen ? $0 : nil }
      }
    }
    .backgroundPreferenceValue(PillPlace.self) { place in
      GeometryReader { room in
        if let place {
          let at = room[place]
          RoundedRectangle(cornerRadius: 6)
            .fill(Look.segThumb)
            .shaded(Look.shadowSm)
            .frame(width: at.width, height: at.height)
            .offset(x: at.minX, y: at.minY)
            .animation(isStill ? nil : Look.motionEase(Look.motionBase), value: chosen)
            .transition(.identity)
        }
      }
    }
    .padding(2)
    .background(Look.segTrack, in: .rect(cornerRadius: Look.radiusSm))
    .contentShape(.focusEffect, .rect(cornerRadius: Look.radiusSm))
    .focusable(isEnabled, interactions: .activate)
    .onKeyPress(keys: [.leftArrow, .rightArrow]) { step($0.key == .rightArrow ? 1 : -1) }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(name)
    .accessibilityAddTraits(.isTabBar)
  }

  private func step(_ by: Int) -> KeyPress.Result {
    let values = choices.compactMap { $0.containerValues.tag(for: Value.self) }
    let at = (values.firstIndex(of: chosen) ?? (by > 0 ? -1 : values.count)) + by
    if values.indices.contains(at) { chosen = values[at] }
    return .handled
  }
}

private struct PillPlace: PreferenceKey {
  static let defaultValue: Anchor<CGRect>? = nil
  static func reduce(value: inout Anchor<CGRect>?, nextValue: () -> Anchor<CGRect>?) { value = value ?? nextValue() }
}

private struct Segment: View {
  let isOn: Bool
  let choice: Subview
  let press: () -> Void

  @Environment(\.isEnabled) private var isEnabled
  @Environment(\.controlSize) private var size
  @Environment(\.buttonSizing) private var room
  @State private var isOver = false

  private var isSmall: Bool { size == .small || size == .mini }

  var body: some View {
    Button(action: press) {
      // Holds the room its bold needs, so choosing one moves nothing beside it.
      ZStack {
        choice.fontWeight(.semibold).hidden().accessibilityHidden(true)
        choice.fontWeight(isOn ? .semibold : .medium)
      }
      .lineLimit(1)
      .font(.system(size: isSmall ? Look.textXs : Look.textBase))
      .foregroundStyle(isOn || isOver ? Look.text : Look.text2)
      .padding(.horizontal, size == .mini ? Look.space2 : isSmall ? 10 : Look.space3)
      .frame(maxWidth: room == .flexible ? .infinity : nil)
      .frame(height: size == .mini ? 22 : isSmall ? 26 : Look.controlH - 4)
      .contentShape(.rect)
      .animation(Look.easeOut(Look.durationMicro), value: isOver)
    }
    .buttonStyle(SegmentPress())
    .focusable(false)
    .opacity(isEnabled || isOn ? 1 : 0.45)
    .onHover { isOver = $0 && isEnabled }
    .accessibilityAddTraits(isOn ? .isSelected : [])
  }
}

private struct SegmentPress: ButtonStyle {
  @Environment(\.accessibilityReduceMotion) private var isStill

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .opacity(configuration.isPressed ? 0.7 : 1)
      .offset(y: configuration.isPressed && !isStill ? 1 : 0)
      .animation(Look.easeOut(Look.durationMicro), value: configuration.isPressed)
  }
}

/// A count beside a choice's name. `holdsTwo` keeps the room of two digits, so a falling count moves nothing.
struct SegmentCount: View {
  enum Tone { case blue, amber }

  let count: Int
  var tone = Tone.blue
  var holdsTwo = false
  /// At 0 it is out of sight, and keeps its room.
  var hidesNone = false

  var body: some View {
    Text("\(count)")
      .font(.system(size: Look.textXs, weight: .bold))
      .monospacedDigit()
      .foregroundStyle(tone == .blue ? Look.onFill : Look.demoPillText)
      .padding(.horizontal, 5)
      .frame(minWidth: holdsTwo ? 27 : 18, minHeight: 18)
      .background(tone == .blue ? Look.activeFill : Look.demoPillBg, in: .rect(cornerRadius: 9))
      .background(Look.surface, in: .rect(cornerRadius: 9))
      .opacity(hidesNone && count == 0 ? 0 : 1)
      .accessibilityHidden(hidesNone && count == 0)
  }
}
