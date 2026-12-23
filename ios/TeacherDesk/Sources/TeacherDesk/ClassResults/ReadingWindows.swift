import SwiftUI
import TeacherKit

/// A reading benchmark: how many are at each level in each window, and how many have moved. A part lists its students
/// (web/BenchmarkResults.tsx).
struct ReadingWindows: View {
  let reading: Rules.ReadingShown
  let results: ClassResults
  let isWide: Bool
  @Environment(Desk.self) private var desk

  private typealias Labels = Rules.ClassResultsLabels
  private static let least: CGFloat = 28

  var body: some View {
    ResultsSection(title: Labels.byWindow) {
    } aside: {
    } content: {
      let layout =
        isWide
        ? AnyLayout(HStackLayout(spacing: Look.space3))
        : AnyLayout(VStackLayout(alignment: .leading, spacing: Look.space1))
      VStack(spacing: isWide ? 6 : Look.space3) {
        ForEach(reading.windows, id: \.name) { window in
          layout {
            Text(window.name).fontWeight(.semibold).frame(width: 132, alignment: .leading)
            if window.parts.isEmpty { untested } else { parts(window.parts) }
          }
        }
      }
      if let moves = reading.moves { moved(moves).padding(.leading, isWide ? 132 + Look.space3 : 0) }
    }
  }

  /// Each as wide as its share of the readers, with room for its count.
  private func parts(_ parts: [Rules.ReadingPart]) -> some View {
    GeometryReader { room in
      let wide = room.size.width - 2 * CGFloat(parts.count - 1)
      let each = wide / parts.reduce(0) { $0 + $1.count }
      let large = parts.filter { $0.count * each >= Self.least }
      let left = wide - Self.least * CGFloat(parts.count - large.count)
      HStack(spacing: 2) {
        ForEach(parts, id: \.key) { part in
          let isLarge = part.count * each >= Self.least
          button(part)
            .frame(width: isLarge ? left * part.count / large.reduce(0) { $0 + $1.count } : Self.least)
        }
      }
    }
    .frame(height: 36)
    .clipShape(.rect(cornerRadius: 6))
  }

  private func button(_ part: Rules.ReadingPart) -> some View {
    Button {
      results.pick(part.key, desk)
    } label: {
      Text("\(Int(part.count))")
        .fontWeight(.bold)
        .foregroundStyle(Look.markWords(part.level))
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Look.markSoft(part.level))
    }
    .buttonStyle(PartButton(isPicked: results.shown?.picked == part.key))
    .accessibilityLabel(part.words)
    .help(part.words)
  }

  private var untested: some View {
    Text(Labels.notTested)
      .font(.system(size: Look.textSm, weight: .medium))
      .foregroundStyle(Look.text2)
      .padding(.horizontal, Look.space3)
      .frame(maxWidth: .infinity, minHeight: 36, alignment: .leading)
      .overlay { RoundedRectangle(cornerRadius: 6).strokeBorder(Look.dividerStrong, lineWidth: 1.5) }
  }

  private func moved(_ moves: Rules.MovesShown) -> some View {
    HStack(spacing: 20) {
      count("↑ \(Int(moves.up))", Labels.movedUp, Look.markWords(3))
      count("\(Int(moves.same))", Labels.same, Look.text)
      count("↓ \(Int(moves.down))", Labels.movedDown, Look.markWords(1))
    }
    .padding(.top, 6)
  }

  private func count(_ many: String, _ name: String, _ colour: Color) -> some View {
    HStack(spacing: 6) {
      Text(many).font(.system(size: Look.textMd, weight: .bold)).foregroundStyle(colour)
      Text(name).font(.system(size: Look.textSm))
    }
    .fixedSize()
    .accessibilityElement(children: .combine)
  }
}
