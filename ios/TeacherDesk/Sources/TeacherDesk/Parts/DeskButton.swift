import SwiftUI

/// The house buttons (ui/Button.module.css). A page names one: `.buttonStyle(.main)`. A button with no style of its own is
/// outlined, or `main` when Return presses it, as a box's blue button does.
struct DeskButton: ButtonStyle {
  enum Kind {
    /// The one thing to do here: blue.
    case main
    /// Beside it, the next most used: pale blue.
    case tinted
    case outline
    /// Outlined, and staying down: a choice that is on.
    case lit
    /// It loses something: red.
    case danger
    /// Outlined, or what Return and its role make it.
    case plain
    /// A picture alone, with no edge: a grey ground under the pointer.
    case quiet
    /// The ⋯ of a page or a card: a grey square (ui/Button.module.css `more`).
    case more
    /// Blue words, with a line under them under the pointer.
    case link
    /// Something the page draws itself: it only dims as it is pressed.
    case bare
  }

  let kind: Kind

  func makeBody(configuration: Configuration) -> some View {
    DeskButtonFace(kind: kind, isPressed: configuration.isPressed, role: configuration.role) { configuration.label }
  }
}

extension ButtonStyle where Self == DeskButton {
  static var main: DeskButton { DeskButton(kind: .main) }
  static var tinted: DeskButton { DeskButton(kind: .tinted) }
  static var outline: DeskButton { DeskButton(kind: .outline) }
  static var danger: DeskButton { DeskButton(kind: .danger) }
  static var house: DeskButton { DeskButton(kind: .plain) }
  static var quiet: DeskButton { DeskButton(kind: .quiet) }
  static var more: DeskButton { DeskButton(kind: .more) }
  static var blueWords: DeskButton { DeskButton(kind: .link) }
  static var bare: DeskButton { DeskButton(kind: .bare) }
}

/// How one looks: a menu's button is drawn with it too.
struct DeskButtonFace<Label: View>: View {
  let kind: DeskButton.Kind
  let isPressed: Bool
  var role: ButtonRole?
  @ViewBuilder let label: Label

  @Environment(\.isEnabled) private var isEnabled
  @Environment(\.controlSize) private var size
  @Environment(\.keyboardShortcut) private var shortcut
  @Environment(\.accessibilityReduceMotion) private var isStill
  @Environment(\.isMenuUnderPointer) private var isMenuUnderPointer
  @State private var isUnderPointer = false

  private var isOver: Bool { (isUnderPointer || isMenuUnderPointer) && isEnabled }

  private var look: DeskButton.Kind {
    guard kind == .plain else { return kind }
    return shortcut == .defaultAction ? role == .destructive ? .danger : .main : .outline
  }

  var body: some View {
    let look = look
    drawn(look)
      // Faded as one, so white words stay white.
      .compositingGroup()
      .opacity(isEnabled ? isPressed ? 0.7 : 1 : 0.45)
      .scaleEffect(isPressed && !isStill && (look == .main || look == .danger) ? 0.97 : 1)
      .animation(Look.easeOut(Look.durationMicro), value: isPressed)
      .onHover { isUnderPointer = $0 }
  }

  @ViewBuilder private func drawn(_ look: DeskButton.Kind) -> some View {
    switch look {
    case .main: boxed(Look.space4, isOver ? Look.btnHoverBlue : Look.activeFill, Look.onFill, .semibold)
    case .danger: boxed(Look.space4, Look.danger, Look.onFill, .semibold, dark: 0.85)
    case .tinted: boxed(Look.space3, Look.btnTint, Look.btnTintText, .semibold, dark: 0.95)
    case .outline, .plain, .lit: outlined(isLit: look == .lit)
    case .more:
      label.labelStyle(.iconOnly).font(.system(size: Look.textMd)).foregroundStyle(Look.text)
        .frame(width: height, height: height)
        .background(isOver ? Look.controlFillHover : Look.controlFill, in: shape)
        .contentShape(shape).contentShape(.focusEffect, shape)
    case .quiet:
      label
        .contentShape(.rect)
        .background {
          RoundedRectangle(cornerRadius: 6).fill(isOver ? Look.overlayHover : .clear).padding(-5)
        }
    case .link: label.underline(isOver).foregroundStyle(Look.link).contentShape(.rect)
    case .bare: label.contentShape(.rect)
    }
  }

  private func outlined(isLit: Bool) -> some View {
    let ink = isLit ? Look.link : role == .destructive ? Look.danger : Look.text
    let edge = isLit ? Look.active : isOver ? Look.text3 : Look.border
    return sized(Look.space3)
      .font(
        .system(
          size: size == .small || size == .mini ? Look.textSm : Look.textBase, weight: isLit ? .semibold : .medium)
      )
      .foregroundStyle(ink)
      .background(isLit ? Look.activeLight : isOver ? Look.overlayHover : .clear, in: shape)
      .overlay { shape.strokeBorder(edge) }
      .contentShape(shape)
      .contentShape(.focusEffect, shape)
  }

  private func boxed(
    _ side: CGFloat, _ fill: Color, _ ink: Color, _ weight: Font.Weight, dark: Double = 1
  ) -> some View {
    sized(side)
      .font(.system(size: size == .large || size == .extraLarge ? Look.textBase : Look.textSm, weight: weight))
      .foregroundStyle(ink)
      .background(fill, in: shape)
      .colorMultiply(isOver ? Color(white: dark) : .white)
      .contentShape(shape)
      .contentShape(.focusEffect, shape)
      .animation(Look.easeOut(Look.durationMicro), value: isOver)
  }

  private var shape: RoundedRectangle { RoundedRectangle(cornerRadius: height < 28 ? 6 : Look.radiusSm) }

  private var height: CGFloat {
    switch size {
    case .mini: 24
    case .small: 28
    case .large: 36
    case .extraLarge: 44
    default: Look.controlH
    }
  }

  private func sized(_ side: CGFloat) -> some View {
    ButtonRoom(side: height < 32 ? side - 2 : side, height: height) { HStack(spacing: 6) { label }.lineLimit(1) }
  }
}

/// A button's room: its words with space at each side, or a square round a picture alone.
private struct ButtonRoom: Layout {
  let side: CGFloat
  let height: CGFloat

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    guard let words = subviews.first else { return .zero }
    let ideal = words.sizeThatFits(.unspecified)
    if ideal.width <= 20 { return CGSize(width: height, height: height) }
    let size = words.sizeThatFits(inside(proposal))
    return CGSize(width: size.width + 2 * side, height: max(height, size.height + 8))
  }

  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
    guard let words = subviews.first else { return }
    let room = words.sizeThatFits(.unspecified).width <= 20 ? .unspecified : inside(proposal)
    words.place(at: CGPoint(x: bounds.midX, y: bounds.midY), anchor: .center, proposal: room)
  }

  private func inside(_ proposal: ProposedViewSize) -> ProposedViewSize {
    ProposedViewSize(width: proposal.width.map { max(0, $0 - 2 * side) }, height: nil)
  }
}
