import SwiftUI
import TeacherKit

private typealias Labels = Rules.AssignmentsLabels

/// What a student or a group recorded, to play in their row (web/recording/Player.tsx).
struct CardPlayer: View {
  let sound: Rules.CardSound
  let cell: Door.Cell
  let model: AssignmentsModel
  @Environment(\.cardRoom) private var room
  @State private var showsKeys = false

  private var deck: CardDeck { model.deck }
  private var reel: CardDeck.Reel { CardDeck.Reel(cell: cell, sound: sound) }

  var body: some View {
    let line =
      room.isNarrowRow
      ? AnyLayout(VStackLayout(alignment: .leading, spacing: Look.space3))
      : AnyLayout(HStackLayout(spacing: Look.space4))
    VStack(alignment: .leading, spacing: Look.space2) {
      line {
        HStack(spacing: Look.space4) {
          PlayRound(isPlaying: deck.isPlaying(reel), size: 48) { deck.toggle(reel) }
          VStack(alignment: .leading, spacing: Look.space1) {
            CardWave(reel: reel, deck: deck)
            parts
          }
        }
        HStack(spacing: Look.space3) {
          speed
          Button(Labels.openInGrader, systemImage: "arrow.up.forward.square", action: openGrader)
          Button("?") { showsKeys.toggle() }
            .help(Labels.keys)
            .accessibilityLabel(Labels.keys)
            .popover(isPresented: $showsKeys, arrowEdge: .bottom) { keys }
        }
        .buttonStyle(SmallPill(height: 26))
        .fixedSize()
      }
      .padding(.horizontal, Look.space4)
      .padding(.vertical, Look.space3)
      .overlay { RoundedRectangle(cornerRadius: Look.radiusLg).strokeBorder(Look.dividerMedium) }
      if deck.reel == reel, !deck.failed.isEmpty {
        Text(deck.failed).font(.system(size: Look.textSm)).foregroundStyle(Look.score1Text).spoken(deck.failed)
      }
      if !sound.also.isEmpty {
        Button(sound.also, systemImage: "paperclip", action: openGrader).buttonStyle(SmallPill(height: 26))
      }
    }
    .task { if deck.ways == nil { await deck.readWays() } }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.recording)
  }

  private func openGrader() { model.grade(cell.assessmentId, from: cell.studentId) }

  /// The time, and each part to go to.
  private var parts: some View {
    let at = deck.time(of: reel)
    let here = sound.parts.lastIndex { $0.from <= at }
    return Wrapping(across: Look.space4, down: Look.space1) {
      SoundTime(at: at, total: sound.total, rules: model.rules)
      ForEach(Array(sound.parts.enumerated()), id: \.element.id) { place, part in
        Button {
          deck.play(reel, from: part.from)
        } label: {
          Text(part.words).underline(place == here)
        }
        .buttonStyle(.plain)
        .foregroundStyle(Look.colour(part.colour))
      }
    }
    .font(.system(size: Look.textXs, weight: .semibold))
  }

  @ViewBuilder private var speed: some View {
    if let ways = deck.ways {
      let name = ways.speeds.first { $0.speed == ways.speed }?.name ?? ""
      Button(name, action: deck.nextSpeed)
        .buttonStyle(.plain)
        .font(.system(size: Look.textXs, weight: .bold))
        .foregroundStyle(Look.text2)
        .frame(minWidth: 32, minHeight: 26)
        .help(Labels.speed)
        .accessibilityLabel("\(Labels.speed), \(name)")
    }
  }

  private var keys: some View {
    let lines = [("Space", Labels.playOrPause), ("← →", Labels.backOrOn), ("Home End", Labels.startOrEnd)]
    return Grid(alignment: .leading, horizontalSpacing: Look.space3, verticalSpacing: Look.space2) {
      ForEach(lines, id: \.0) { key, does in
        GridRow {
          Text(key).bold()
          Text(does)
        }
      }
    }
    .font(.system(size: Look.textXs))
    .padding(Look.space3)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.keys)
  }
}

/// Play, or Pause.
struct PlayRound: View {
  let isPlaying: Bool
  let size: CGFloat
  let press: () -> Void

  var body: some View {
    Button(action: press) {
      Image(systemName: isPlaying ? "pause.fill" : "play.fill")
        .font(.system(size: size * 0.4, weight: .semibold))
        .foregroundStyle(Look.onFill)
        .frame(width: size, height: size)
        .background(Look.activeFill, in: .circle)
        .contentShape(.circle)
    }
    .buttonStyle(.plain)
    .help(isPlaying ? Labels.pause : Labels.play)
    .accessibilityLabel(isPlaying ? Labels.pause : Labels.play)
  }
}

/// "0:42 / 8:57".
struct SoundTime: View {
  let at: Double
  let total: String
  let rules: Rules
  @State private var clock = "0:00"

  var body: some View {
    Text("\(clock) / \(total)").monospacedDigit().fixedSize()
      .task(id: Int(at / 1000)) { if let now = try? await rules.clockOf(at) { clock = now } }
  }
}

/// The sound, drawn. A press goes there, and so do the arrows, five seconds at a time.
private struct CardWave: View {
  let reel: CardDeck.Reel
  let deck: CardDeck
  @FocusState private var isIn: Bool

  private static let step = 5000.0
  private static let height: CGFloat = 38

  var body: some View {
    let (length, at) = (max(1, reel.sound.length), deck.time(of: reel))
    GeometryReader { room in
      Canvas { context, size in draw(context, size, played: size.width * at / length) }
        .contentShape(.rect)
        .onTapGesture(coordinateSpace: .local) { place in
          isIn = true
          deck.seek(reel, to: place.x / max(1, room.size.width) * length)
        }
    }
    .frame(height: Self.height)
    .contentShape(.focusEffect, .rect(cornerRadius: Look.radiusXs))
    .focusable()
    .focused($isIn)
    .onKeyPress(keys: [.leftArrow, .rightArrow, .home, .end, .space], phases: [.down, .repeat], action: keyed)
    .onChange(of: isIn) { deck.hasKeyboard = isIn }
    .onDisappear { if isIn { deck.hasKeyboard = false } }
    .accessibilityElement()
    .accessibilityLabel(Labels.recordingAt)
    .accessibilityValue(Duration.milliseconds(at).formatted(.time(pattern: .minuteSecond)))
    .accessibilityAdjustableAction { deck.seek(reel, to: at + ($0 == .increment ? Self.step : -Self.step)) }
  }

  private func keyed(_ press: KeyPress) -> KeyPress.Result {
    guard press.modifiers.isDisjoint(with: [.command, .control, .option]) else { return .ignored }
    let at = deck.time(of: reel)
    switch press.key {
    case .leftArrow: deck.seek(reel, to: at - Self.step)
    case .rightArrow: deck.seek(reel, to: at + Self.step)
    case .home: deck.seek(reel, to: 0)
    case .end: deck.seek(reel, to: reel.sound.length)
    default: if press.phase == .down { deck.toggle(reel) }
    }
    return .handled
  }

  private func draw(_ context: GraphicsContext, _ size: CGSize, played: CGFloat) {
    let (sound, step) = (reel.sound, size.width / CGFloat(max(1, reel.sound.bars.count)))
    for (place, bar) in sound.bars.enumerated() {
      let tall = max(2, size.height * bar.height / 100)
      let box = CGRect(
        x: CGFloat(place) * step, y: (size.height - tall) / 2, width: max(1, step - 1), height: tall)
      let colour = bar.colour.isEmpty ? Look.active : Look.colour(bar.colour)
      context.fill(
        Path(roundedRect: box, cornerRadius: 1), with: .color(colour.opacity(box.midX <= played ? 1 : 0.28)))
    }
    // Where a part begins.
    for part in sound.parts.dropFirst() {
      let x = size.width * part.from / max(1, sound.length)
      context.fill(Path(CGRect(x: x, y: 0, width: 1, height: size.height)), with: .color(Look.text2))
    }
  }
}
