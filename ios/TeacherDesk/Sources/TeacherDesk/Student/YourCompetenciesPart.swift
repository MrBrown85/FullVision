import SwiftUI
import TeacherKit

private typealias Labels = Rules.StudentLabels

/// How the levels split, then the strongest competencies and the ones to focus on next
/// (features/student/web/YourCompetencies.tsx).
struct YourCompetenciesPart: View {
  let competencies: Rules.YourCompetencies
  let chart: Rules.YearChart?
  /// The one All Your Work is narrowed to.
  let picked: Door.CompetencyId?
  @Binding var pointed: Pointed?
  let pick: (Door.CompetencyId) -> Void
  let showAll: () -> Void
  @Environment(\.overviewSizes) private var sizes

  var body: some View {
    let total = Int(competencies.total)
    VStack(alignment: .leading, spacing: Look.space3) {
      HStack(alignment: .firstTextBaseline) {
        PartTitle(Labels.yourCompetencies, size: 22, level: .h3)
        Spacer()
        if competencies.scored > 0 {
          GoButton("See All \(total)", showAll)
        } else {
          Text("None of \(total) assessed yet").foregroundStyle(Look.text2)
        }
      }
      if competencies.scored > 0, !competencies.split.isEmpty { split }
      if !competencies.groups.isEmpty {
        // Side by side, or one under the other in a narrow window.
        ViewThatFits(in: .horizontal) {
          HStack(alignment: .top, spacing: 28) { groups.frame(minWidth: 300) }
          VStack(spacing: Look.space4) { groups }
        }
      }
    }
    .padding(sizes.room)
    .boxed()
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.yourCompetencies)
  }

  private var groups: some View {
    ForEach(competencies.groups, id: \.name) { group in
      VStack(alignment: .leading, spacing: 6) {
        PartTitle(group.name, size: Look.textSm, level: .h4).foregroundStyle(Look.text2)
        ForEach(group.bars) { bar in
          CompetencyBarPart(
            bar: bar, isPicked: picked == bar.id, isLit: isLit(bar), pointed: $pointed, pick: pick)
        }
      }
      .frame(maxWidth: .infinity, alignment: .topLeading)
    }
  }

  private var split: some View {
    let all = competencies.split
    let count = all.reduce(0) { $0 + $1.count }
    return VStack(alignment: .leading, spacing: Look.space2) {
      GeometryReader { room in
        // Each has room for its number, and the rest is shared by how many there are.
        let least: CGFloat = 24
        let share = max(room.size.width - (least + 2) * CGFloat(all.count) + 2, 0) / count
        HStack(spacing: 2) {
          ForEach(all, id: \.level) { part in
            Text("\(Int(part.count))")
              .font(.system(size: Look.textSm, weight: .bold))
              .foregroundStyle(part.level == 0 ? Look.text2 : Look.markWords(part.level))
              .padding(.leading, share * part.count > 12 ? Look.space2 : 0)
              .frame(
                width: least + share * part.count, height: 28, alignment: share * part.count > 12 ? .leading : .center
              )
              .background(part.level == 0 ? Look.segTrack : Look.markSoft(part.level), in: .rect(cornerRadius: 4))
              .opacity(isDim(part.level) ? 0.4 : 1)
              .animation(.easeInOut(duration: Look.durationMicro), value: isDim(part.level))
              .help("\(Int(part.count)) \(part.name)")
              .onHover { point($0, part.level) }
          }
        }
      }
      .frame(height: 28)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(all.map { "\(Int($0.count)) \($0.name)" }.joined(separator: ", "))
      Wrapping(across: 14, down: Look.space1) {
        ForEach(all, id: \.level) { part in
          HStack(spacing: 6) {
            RoundedRectangle(cornerRadius: 2)
              .fill(part.level == 0 ? Look.segTrack : Look.mark(part.level)).frame(width: 10, height: 10)
            Text(part.name)
          }
          .contentShape(.rect)
          .onHover { point($0, part.level) }
        }
      }
      .font(.system(size: Look.textXs))
      .foregroundStyle(Look.text2)
      .accessibilityHidden(true)
    }
  }

  private func isDim(_ level: Double) -> Bool {
    if case .level(let at) = pointed { at != level } else { false }
  }

  private func point(_ isOver: Bool, _ level: Double) {
    if isOver { pointed = .level(level) } else if pointed == .level(level) { pointed = nil }
  }

  /// Whether a competency goes with what is pointed at. Where nothing on this card does, nothing dims.
  private func isLit(_ bar: Rules.CompetencyBar) -> Bool {
    switch pointed {
    case nil: return true
    case .competency(let id): return id == bar.id
    case .level(let level): return level == bar.level
    case .day(let day):
      let scored = chart?.points.first { $0.day == day }?.competencyIds ?? []
      let those = competencies.groups.flatMap(\.bars).filter { scored.contains($0.id) }
      return those.isEmpty || those.contains(bar)
    }
  }
}

/// One competency by name. A press narrows All Your Work to its work, and again shows all of it.
private struct CompetencyBarPart: View {
  let bar: Rules.CompetencyBar
  let isPicked: Bool
  let isLit: Bool
  @Binding var pointed: Pointed?
  let pick: (Door.CompetencyId) -> Void
  @Environment(\.overviewSizes) private var sizes

  var body: some View {
    let isPointed = pointed == .competency(bar.id)
    let shape = RoundedRectangle(cornerRadius: Look.radiusSm)
    Button {
      pick(bar.id)
    } label: {
      HStack(spacing: Look.space4) {
        Text(bar.name)
          .font(.system(size: sizes.read, weight: .semibold))
          .fixedSize(horizontal: false, vertical: true)
          .multilineTextAlignment(.leading)
        Spacer(minLength: 0)
        Text("\(Text(bar.text).font(.system(size: 20, weight: .bold))) \(bar.word) \(arrow)")
          .font(.system(size: Look.textMd, weight: .semibold))
          .fixedSize()
      }
      .foregroundStyle(Look.markWords(bar.level))
      .padding(.horizontal, Look.space4)
      .padding(.vertical, Look.space2)
      .frame(minHeight: 46)
      .background(Look.markSoft(bar.level), in: shape)
      .overlay {
        if isPicked || isPointed { shape.stroke(isPicked ? Look.active : Look.border2, lineWidth: 2) }
      }
      .contentShape(.rect)
    }
    .buttonStyle(.bare)
    .disabled(bar.pieces.isEmpty)
    .opacity(isLit ? 1 : 0.28)
    .animation(.easeInOut(duration: Look.durationMicro), value: isLit)
    .onHover { isOver in
      if isOver { pointed = .competency(bar.id) } else if isPointed { pointed = nil }
    }
    .help([bar.moved, does].filter { !$0.isEmpty }.joined(separator: "\n"))
    .accessibilityLabel(bar.said)
    .accessibilityAddTraits(isPicked ? .isSelected : [])
  }

  private var does: String {
    let count = bar.pieces.count
    return isPicked ? Labels.showAllWork : "Show its \(count) \(count == 1 ? "piece" : "pieces")"
  }

  private var arrow: String {
    switch bar.way {
    case .up: "↑"
    case .down: "↓"
    case .steady, .unknown: ""
    }
  }
}
