import SwiftUI
import TeacherKit

private typealias Labels = Rules.NewAssessmentLabels

/// One subject of the form, on a white card, under its title if it has one (ui/Card.tsx).
struct FormCard<Beside: View, Content: View>: View {
  var title = ""
  /// On the title's line.
  @ViewBuilder let beside: Beside
  @ViewBuilder let content: Content

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space4) {
      if !title.isEmpty {
        HStack(spacing: Look.space3) {
          Text(title).font(.system(size: Look.textLg, weight: .semibold)).accessibilityAddTraits(.isHeader)
          beside
        }
      }
      content
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(EdgeInsets(top: Look.space5, leading: Look.space6, bottom: Look.space6, trailing: Look.space6))
    .modifier(Paper())
    .accessibilityElement(children: .contain)
    .accessibilityLabel(title)
  }
}

extension FormCard where Beside == EmptyView {
  init(title: String = "", @ViewBuilder content: () -> Content) {
    self.init(title: title, beside: { EmptyView() }, content: content)
  }
}

/// The name over something to fill in.
struct FormLabel: View {
  let words: String

  var body: some View { Text(words).font(.system(size: Look.textSm, weight: .medium)).foregroundStyle(Look.text2) }
}

/// Something to fill in, with its name above it. Below it, what is wrong with it and a hint (ui/Labelled.tsx).
struct FormField<Content: View>: View {
  let label: String
  var problem = ""
  var hint = ""
  @ViewBuilder let content: Content

  var body: some View {
    VStack(alignment: .leading, spacing: 5) {
      FormLabel(words: label).accessibilityHidden(true)
      content.labelsHidden()
      if !problem.isEmpty { FormNote(problem: problem) }
      if !hint.isEmpty { FormNote(hint: hint) }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

/// What is wrong with a part of the form, or a line about it.
struct FormNote: View {
  var problem = ""
  var hint = ""

  var body: some View {
    if !problem.isEmpty || !hint.isEmpty {
      Text(problem.isEmpty ? hint : problem)
        .font(.system(size: Look.textSm, weight: problem.isEmpty ? .regular : .medium))
        .foregroundStyle(problem.isEmpty ? Look.text2 : Look.score1Text)
        .fixedSize(horizontal: false, vertical: true)
    }
  }
}

/// Blue words that do something.
struct FormWords: View {
  let words: String
  var size = Look.textSm
  let press: () -> Void
  @State private var isOver = false

  var body: some View {
    Button(action: press) {
      Text(words).font(.system(size: size, weight: .medium)).foregroundStyle(Look.link).underline(isOver)
        .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .pointerStyle(.link)
    .onHover { isOver = $0 }
  }
}

/// A tick box as wide as its space, with an icon and its name (web/Tick.tsx).
struct FormTick: View {
  let symbol: String
  let name: String
  var spoken = ""
  let isOn: Bool
  var isHeld = false
  let press: () -> Void
  @State private var isOver = false

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: 5)
    Button(action: press) {
      HStack(spacing: 6) {
        Image(systemName: symbol).foregroundStyle(isOn ? Look.link : isOver ? Look.text : Look.text2)
        // Holds the room its bold needs, so ticking it moves nothing.
        Text(name).fontWeight(.semibold).hidden().overlay(alignment: .leading) {
          Text(name).fontWeight(isOn ? .semibold : .medium)
        }
        .multilineTextAlignment(.leading)
        .frame(maxWidth: .infinity, alignment: .leading)
        shape.fill(isOn ? Look.activeFill : Look.surface)
          .strokeBorder(isOn ? Look.activeFill : Look.text3, lineWidth: 1.5)
          .overlay {
            if isOn {
              Image(systemName: "checkmark").font(.system(size: 10, weight: .bold)).foregroundStyle(Look.onFill)
            }
          }
          .frame(width: 18, height: 18)
      }
      .font(.system(size: Look.textBase))
      .foregroundStyle(isOn || isOver ? Look.text : Look.text2)
      .padding(.horizontal, Look.space2)
      .padding(.vertical, Look.space1)
      .frame(minHeight: 32)
      .background(isOn ? Look.activeLight : Look.segTrack, in: .rect(cornerRadius: Look.radiusSm))
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .disabled(isHeld)
    .onHover { isOver = $0 && !isHeld }
    .accessibilityLabel(spoken.isEmpty ? name : spoken)
    .accessibilityAddTraits(isOn ? [.isToggle, .isSelected] : .isToggle)
  }
}

/// A box's edge where it is typed in on a grid: quiet until the pointer is over it when it is `isQuiet`, blue with a soft
/// ring while it has the keyboard.
struct QuietBox: ViewModifier {
  let isIn: Bool
  var isQuiet = false
  @State private var isOver = false

  func body(content: Content) -> some View {
    let shape = RoundedRectangle(cornerRadius: Look.radiusSm)
    let edge = isIn ? Look.active : isQuiet && !isOver ? .clear : Look.border
    content
      .textFieldStyle(.plain)
      .padding(.horizontal, Look.space2)
      .padding(.vertical, Look.space1)
      .background { if !isQuiet { shape.fill(Look.surface) } }
      .overlay { shape.strokeBorder(edge) }
      .background { if isIn { shape.inset(by: -1.5).stroke(Look.active.opacity(0.15), lineWidth: 3) } }
      .onHover { isOver = $0 }
      .animation(.easeOut(duration: Look.durationMicro), value: isIn)
  }
}

/// Columns of one width that share the row, as many as fit at `least` wide.
struct FitColumns: Layout {
  let least: CGFloat
  var across = Look.space3
  var down = Look.space4

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let width = proposal.width ?? least
    return CGSize(width: width, height: rows(subviews, in: width).reduce(-down) { $0 + $1.tall + down })
  }

  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
    var top = bounds.minY
    for row in rows(subviews, in: bounds.width) {
      for (at, part) in row.parts.enumerated() {
        part.place(
          at: CGPoint(x: bounds.minX + CGFloat(at) * (row.wide + across), y: top),
          proposal: ProposedViewSize(width: row.wide, height: nil))
      }
      top += row.tall + down
    }
  }

  private struct Row {
    let parts: [LayoutSubview]
    let wide: CGFloat
    let tall: CGFloat
  }

  private func rows(_ parts: Subviews, in width: CGFloat) -> [Row] {
    guard !parts.isEmpty else { return [] }
    let count = min(parts.count, max(1, Int((width + across) / (least + across))))
    let wide = max(0, (width - across * CGFloat(count - 1)) / CGFloat(count))
    return stride(from: 0, to: parts.count, by: count).map { from in
      let some = Array(parts[from..<min(from + count, parts.count)])
      let tall = some.map { $0.sizeThatFits(ProposedViewSize(width: wide, height: nil)).height }.max() ?? 0
      return Row(parts: some, wide: wide, tall: tall)
    }
  }
}
/// A chip that is on or off.
struct PressChip: View {
  let name: String
  let isOn: Bool
  var isOff = false
  var colour: Color?
  /// Its words while it is not pressed.
  var ink: Color?
  let press: () -> Void

  var body: some View {
    let fill = colour ?? Look.activeFill
    Button(action: press) {
      HStack(spacing: Look.space1) {
        if isOn { Image(systemName: "checkmark").imageScale(.small) }
        Text(name).lineLimit(1)
      }
      .font(.system(size: Look.textSm, weight: .semibold))
      .foregroundStyle(isOn ? Look.onFill : ink ?? Look.text)
      .padding(.horizontal, Look.space3)
      .frame(height: 26)
      .background(isOn ? fill : Look.controlFill, in: .capsule)
      .contentShape(.capsule)
    }
    .buttonStyle(.plain)
    .disabled(isOff)
    .accessibilityLabel(name)
    .accessibilityAddTraits(isOn ? .isSelected : [])
  }
}
