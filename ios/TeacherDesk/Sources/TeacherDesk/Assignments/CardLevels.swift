import SwiftUI
import TeacherKit

/// A row's levels in one bar. The chosen one has its − and + beside its name (web/grading/LevelBar.tsx).
struct CardLevels: View {
  let line: Rules.CardLine
  let pick: (Double) -> Void
  let sign: (Int) -> Void
  @Environment(\.cardRoom) private var room

  private static let edge: CGFloat = 2
  private static let round: CGFloat = 7
  /// − and + take this much of the chosen level.
  private static let signs: CGFloat = 59

  var body: some View {
    let isShort = shortened
    HStack(spacing: 0) {
      ForEach(Array(line.levels.enumerated()), id: \.element.key) { at, level in
        part(level, isShort: isShort.contains(level.key))
          .background(alignment: .leading) {
            if at > 0, !level.isChosen, !line.levels[at - 1].isChosen {
              Look.dividerHeavy.frame(width: 1, height: 16)
            }
          }
      }
    }
    .padding(Self.edge)
    .background(Look.segTrack, in: .rect(cornerRadius: Self.round + Self.edge))
    .disabled(line.isLocked)
    .opacity(line.isLocked ? 0.45 : 1)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(line.spoken)
  }

  /// The levels whose whole name has no room. The chosen one is short by itself, and the others are short together.
  private var shortened: Set<Double> {
    guard room.bar > 0, !line.levels.isEmpty else { return [] }
    let each = (room.bar - Self.edge * 2) / CGFloat(line.levels.count) - Look.space1 * 2
    func isCut(_ level: Rules.WorkLevel) -> Bool {
      let number = level.number.isEmpty ? 0 : Measured.width(level.number, Look.textBase, .bold) + Look.space1
      return number + Measured.width(level.name, Look.textBase, level.isChosen ? .bold : .medium)
        > each - (level.isChosen && !line.signs.isEmpty ? Self.signs : 0)
    }
    let chosen = line.levels.filter { $0.isChosen && isCut($0) }
    let others = line.levels.filter { !$0.isChosen }
    return Set((chosen + (others.contains(where: isCut) ? others : [])).map(\.key))
  }

  private func part(_ level: Rules.WorkLevel, isShort: Bool) -> some View {
    HStack(spacing: 0) {
      Button {
        if !RepeatPress.isNow { pick(level.key) }
      } label: {
        HStack(spacing: Look.space1) {
          if !level.number.isEmpty { Text(level.number).bold() }
          if !isShort || level.number.isEmpty { Text(isShort ? level.short : level.name) }
        }
        .font(.system(size: Look.textBase, weight: level.isChosen ? .bold : .medium))
        .foregroundStyle(level.isChosen ? Look.onMark : Look.text)
        .lineLimit(1)
        .padding(.horizontal, Look.space1)
        .frame(maxWidth: .infinity, minHeight: 32)
      }
      .buttonStyle(LevelPress(isChosen: level.isChosen))
      .accessibilityLabel([level.number, level.name].filter { !$0.isEmpty }.joined(separator: " "))
      .accessibilityAddTraits(level.isChosen ? .isSelected : [])
      if level.isChosen, !line.signs.isEmpty {
        HStack(spacing: 0) { ForEach(line.signs, id: \.sign) { signButton($0, level) } }.padding(.trailing, 3)
      }
    }
    .background { fill(level) }
    .animation(.easeOut(duration: Look.durationMicro), value: level.isChosen)
    .help(level.tip)
  }

  /// Its criteria disagree: striped.
  private func fill(_ level: Rules.WorkLevel) -> some View {
    RoundedRectangle(cornerRadius: Self.round)
      .fill(Look.mark(level.level))
      .overlay { if level.isChosen, line.isMixed { MixedStripes().clipShape(.rect(cornerRadius: Self.round)) } }
      .shadow(color: .black.opacity(0.06), radius: 1, y: 1)
      .opacity(level.isChosen ? 1 : 0)
  }

  private func signButton(_ each: Rules.WorkSign, _ level: Rules.WorkLevel) -> some View {
    Button {
      // The second press of a double click on a level can land here, where − and + have come up.
      if !RepeatPress.isNow { sign(Int(each.sign)) }
    } label: {
      Text(each.mark)
        .font(.system(size: Look.textLg, weight: .bold))
        .foregroundStyle(each.isOn ? Look.mark(level.level) : Look.onMark)
        .frame(width: 28, height: 26)
        .background { if each.isOn { RoundedRectangle(cornerRadius: 6).fill(Look.onMark) } }
        .contentShape(.rect)
        .opacity(each.isOff ? 0.45 : 1)
    }
    .buttonStyle(.plain)
    .disabled(each.isOff)
    .help(each.label)
    .accessibilityLabel(each.label)
    .accessibilityAddTraits(each.isOn ? .isSelected : [])
  }
}

/// A level not given tints under the pointer, and more while it is held.
private struct LevelPress: ButtonStyle {
  let isChosen: Bool
  @State private var isOver = false
  @Environment(\.isEnabled) private var isEnabled

  func makeBody(configuration: Configuration) -> some View {
    let tint = configuration.isPressed ? Look.overlayPressed : isOver ? Look.overlayHover : .clear
    configuration.label
      .background(isChosen || !isEnabled ? .clear : tint, in: .rect(cornerRadius: 7))
      .contentShape(.rect)
      .onHover { isOver = $0 }
  }
}

private struct MixedStripes: View {
  var body: some View {
    Canvas { context, size in
      var lines = Path()
      for x in stride(from: -size.height, to: size.width, by: 7) {
        lines.move(to: CGPoint(x: x, y: size.height))
        lines.addLine(to: CGPoint(x: x + size.height, y: 0))
      }
      context.stroke(lines, with: .color(Look.onMark.opacity(0.2)), lineWidth: 2)
    }
    .accessibilityHidden(true)
  }
}

/// How wide words are, each measured once.
@MainActor enum Measured {
  private struct Words: Hashable {
    let words: String
    let size: CGFloat
    let weight: CGFloat
  }
  private static var kept: [Words: CGFloat] = [:]

  static func width(_ words: String, _ size: CGFloat, _ weight: NSFont.Weight = .regular) -> CGFloat {
    let key = Words(words: words, size: size, weight: weight.rawValue)
    if let width = kept[key] { return width }
    let font = NSFont.systemFont(ofSize: size, weight: weight)
    let width = ceil(NSAttributedString(string: words, attributes: [.font: font]).size().width)
    kept[key] = width
    return width
  }
}

/// How an open card's rows sit in its width.
struct CardRoom: Equatable {
  var width: CGFloat = 0
  /// The columns under the levels are one under another: a word is too long for its own, and is never broken.
  var isStacked = false

  static let side: CGFloat = 200
  /// Too narrow for a row's name beside its levels.
  var isNarrowRow: Bool { width > 0 && width < 640 }
  var isNarrowLedger: Bool { width > 0 && width < 760 }
  /// The bar's own width.
  var bar: CGFloat {
    width <= 0 ? 0 : width - Look.space4 * 2 - Look.space5 - (isNarrowRow ? 0 : Self.side + Look.space3)
  }

  @MainActor init(width: CGFloat = 0, in open: Rules.OpenCard? = nil) {
    self.width = width
    guard width > 0, let rows = open?.blocks.first?.rows else { return }
    // The rubric is the same for everyone.
    isStacked = rows.contains { row in
      guard let levels = (row.line ?? row.own.first)?.levels, !levels.isEmpty else { return false }
      let each = (bar - CGFloat(levels.count - 1) * 2) / CGFloat(levels.count) - Look.space2 * 2 - 2
      return levels.contains { level in
        level.words.split(separator: " ").contains { Measured.width(String($0), Look.textXs) > each }
          || level.checks.contains { check in
            check.words.split(separator: " ").contains { Measured.width(String($0), Look.textXs) > each - 20 }
          }
      }
    }
  }
  init() {}
}

extension EnvironmentValues {
  @Entry var cardRoom = CardRoom()
}
