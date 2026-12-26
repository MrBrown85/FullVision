import SwiftUI
import TeacherKit

/// 0 to 100%: the markers on top are what each step counts as, and the bands below what a points score shows as
/// (features/class-settings/web/Ruler.tsx). Locked, a press on a marker points to Edit.
struct ScaleRuler: View {
  let model: GradingModel
  let ruler: Rules.RulerNow
  let onLocked: () -> Void

  var body: some View {
    GeometryReader { RulerDrawn(model: model, ruler: ruler, onLocked: onLocked, width: max($0.size.width, 1)) }
      .frame(minWidth: 420, maxWidth: .infinity)
      .frame(height: RulerDrawn.top + 82)
      .padding(.horizontal, 18)
      .padding(.vertical, Look.space2)
      .overlay {
        if model.draft != nil { RoundedRectangle(cornerRadius: Look.radius).strokeBorder(Look.active, lineWidth: 1.5) }
      }
  }
}

/// The ruler, as wide as there is room for.
private struct RulerDrawn: View {
  let model: GradingModel
  let ruler: Rules.RulerNow
  let onLocked: () -> Void
  let width: CGFloat
  @FocusState private var focus: String?
  /// A locked marker gives a little under a pull, and goes back.
  @State private var pull: (key: String, by: CGFloat)?
  @Environment(\.accessibilityReduceMotion) private var isStill

  /// How far down the bands start.
  static let top: CGFloat = 66
  private var top: CGFloat { Self.top }
  private let bandHeight: CGFloat = 34
  private let space = "scale-ruler"
  private var isEditing: Bool { model.draft != nil }

  var body: some View {
    ZStack(alignment: .topLeading) {
      Color.clear
      if isEditing { ForEach(ruler.ghosts, id: \.key) { ghost($0) } }
      ForEach(ruler.bands, id: \.level) { band($0) }
      ForEach(ruler.grips.filter(\.isStart), id: \.key) { start($0) }
      ForEach(ruler.grips.filter { !$0.isStart }, id: \.key) { marker($0) }
      ForEach([0, 25, 50, 75, 100], id: \.self) { tick in
        Text("\(tick)%")
          .font(.system(size: 11))
          .foregroundStyle(Look.text2)
          .fixedSize()
          .position(x: width * CGFloat(tick) / 100, y: top + 73)
          .accessibilityHidden(true)
      }
    }
    .coordinateSpace(.named(space))
    .animation(model.preset == nil || isStill ? nil : Look.motionEase(0.2), value: ruler)
  }

  private func x(_ percent: Double) -> CGFloat { width * percent / 100 }

  private func band(_ band: Rules.RulerBand) -> some View {
    let across = max(0, x(band.to) - x(band.from))
    return Text(band.name)
      .font(.system(size: Look.textXs, weight: .semibold))
      .lineLimit(1)
      .foregroundStyle(ScaleLook.words(band.level))
      .frame(width: across, height: bandHeight)
      .background(ScaleLook.fill(band.level))
      .clipped()
      .clipShape(
        .rect(
          topLeadingRadius: band.level == 1 ? 6 : 0, bottomLeadingRadius: band.level == 1 ? 6 : 0,
          bottomTrailingRadius: band.level == 4 ? 6 : 0, topTrailingRadius: band.level == 4 ? 6 : 0)
      )
      .offset(x: x(band.from), y: top)
      .accessibilityHidden(true)
  }

  private func marker(_ grip: Rules.RulerGrip) -> some View {
    let down: CGFloat = grip.isLow ? 24 : 0
    return VStack(spacing: 0) {
      held(grip) { pill(grip.text, fill: ScaleLook.fill(grip.level), ink: ScaleLook.words(grip.level)) }
      Rectangle().fill(Look.text3).frame(width: 1.5, height: top - 20 - down)
    }
    .position(x: x(grip.percent), y: down + (top - down) / 2)
  }

  private func start(_ grip: Rules.RulerGrip) -> some View {
    VStack(spacing: 2) {
      RoundedRectangle(cornerRadius: 2).fill(Look.text2).frame(width: 3, height: 42)
      held(grip) { tab(grip.text) }
    }
    .position(x: x(grip.percent), y: top - 4 + 32)
  }

  private func pill(_ text: String, fill: Color, ink: Color) -> some View {
    Text(text)
      .font(.system(size: 11, weight: .bold))
      .foregroundStyle(ink)
      .fixedSize()
      .padding(.horizontal, 6)
      .frame(minWidth: 28, minHeight: 20)
      .background(fill, in: .capsule)
      .overlay { Capsule().strokeBorder(ink) }
  }

  private func tab(_ text: String) -> some View {
    Text(text)
      .font(.system(size: 11, weight: .semibold))
      .foregroundStyle(isEditing ? Look.text : Look.text2)
      .fixedSize()
      .padding(.horizontal, 6)
      .frame(height: 20)
      .background(isEditing ? Look.surface : .clear, in: .rect(cornerRadius: 6))
      .overlay { RoundedRectangle(cornerRadius: 6).strokeBorder(isEditing ? Look.border : .clear) }
  }

  /// Dragged, nudged with the arrows, or pressed to type.
  private func held(_ grip: Rules.RulerGrip, @ViewBuilder _ look: () -> some View) -> some View {
    let isPicked = model.picked == grip.key
    return look()
      .overlay {
        RoundedRectangle(cornerRadius: grip.isStart ? 8 : 12)
          .strokeBorder(isPicked || focus == grip.key ? Look.text : .clear, lineWidth: 2)
          .padding(-4)
      }
      .offset(x: pull?.key == grip.key ? pull?.by ?? 0 : 0)
      .contentShape(.rect)
      .help(grip.says)
      .focusable(isEditing)
      .focusEffectDisabled()
      .focused($focus, equals: grip.key)
      .onKeyPress(keys: [.leftArrow, .rightArrow]) { press in
        guard press.modifiers.isDisjoint(with: [.command, .option, .control]) else { return .ignored }
        let step = press.modifiers.contains(.shift) ? (grip.isStart ? 5.0 : 1) : (grip.isStart ? 1 : 0.1)
        nudge(grip, press.key == .rightArrow ? step : -step)
        return .handled
      }
      .onKeyPress(keys: [.space, .return]) { _ in
        model.pick(grip.key)
        return .handled
      }
      .onTapGesture { isEditing ? model.pick(grip.key) : onLocked() }
      .gesture(
        DragGesture(minimumDistance: 2, coordinateSpace: .named(space)).onChanged { move(grip, $0.location.x) },
        isEnabled: isEditing
      )
      .gesture(
        DragGesture(minimumDistance: 2).onChanged { pull = (grip.key, max(-8, min(8, $0.translation.width / 4))) }
          .onEnded { _ in
            withAnimation(isStill ? nil : Look.easeOut(Look.motionFast)) { pull = nil }
            onLocked()
          },
        isEnabled: !isEditing
      )
      .accessibilityElement()
      .accessibilityLabel(grip.says)
      .accessibilityAddTraits(isEditing ? .isButton : [])
      .accessibilityAction { if isEditing { model.pick(grip.key) } }
      .accessibilityAdjustableAction { way in
        guard isEditing else { return }
        nudge(grip, (grip.isStart ? 1 : 0.1) * (way == .increment ? 1 : -1))
      }
  }

  private func nudge(_ grip: Rules.RulerGrip, _ by: Double) { model.type(grip.key, String(grip.percent + by)) }

  private func move(_ grip: Rules.RulerGrip, _ to: CGFloat) {
    let at = Double(to / width) * 100
    guard abs(at - grip.percent) >= 0.05 else { return }
    let near = grip.isStart ? at.rounded() : (at * 10).rounded() / 10
    model.drag(grip.key, to: max(grip.low, min(grip.high, near)))
  }

  /// Where it was saved. A press puts it back.
  private func ghost(_ ghost: Rules.RulerGhost) -> some View {
    let down: CGFloat = ghost.isLow ? 24 : 0
    return Button {
      model.putBack(ghost.key)
    } label: {
      Text(ghost.text)
        .font(.system(size: 11, weight: .semibold))
        .foregroundStyle(Look.text2)
        .fixedSize()
        .padding(.horizontal, 6)
        .frame(minWidth: 28, minHeight: 20)
        .background(Look.surface, in: .rect(cornerRadius: ghost.isStart ? 6 : 10))
        .overlay {
          RoundedRectangle(cornerRadius: ghost.isStart ? 6 : 10)
            .strokeBorder(Look.text3, style: StrokeStyle(lineWidth: 1, dash: [3]))
        }
    }
    .buttonStyle(.bare)
    .help(ghost.back)
    .accessibilityLabel(ghost.back)
    .position(x: x(ghost.percent), y: ghost.isStart ? top + 50 : down + 10)
  }
}

/// The ruler's four fills, each with the words on it.
enum ScaleLook {
  static func fill(_ level: Double) -> Color {
    switch level {
    case 1: Look.score1Bg
    case 2: Look.score2Bg
    case 3: Look.score3Bg
    default: Look.score4Bg
    }
  }
  static func words(_ level: Double) -> Color {
    switch level {
    case 1: Look.score1Text
    case 2: Look.score2Text
    case 3: Look.score3Text
    default: Look.score4Text
    }
  }
}
