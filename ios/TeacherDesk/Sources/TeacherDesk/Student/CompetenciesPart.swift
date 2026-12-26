import SwiftUI
import TeacherKit

private typealias Labels = Rules.StudentLabels

extension EnvironmentValues {
  /// The page has too little room for what stands side by side: what is in it goes one under the other.
  @Entry var isNarrowPage = false
}

/// How wide each part of a competency's row is, and the names over them.
private enum Column {
  static let scale: CGFloat = 140
  static let level: CGFloat = 130
  static let since: CGFloat = 160
  static let evidence: CGFloat = 200
  static let arrow: CGFloat = 12
}

/// Every competency of the class, with where the student stands in each (features/student/web/Competencies.tsx).
struct CompetenciesPart: View {
  let shown: Rules.CompetenciesOpen
  let model: StudentModel
  @Environment(\.isNarrowPage) private var isNarrow

  var body: some View {
    let tab = shown.tab
    VStack(alignment: .leading, spacing: Look.space4) {
      HStack(spacing: Look.space2) {
        PartTitle(Labels.competencies, size: Look.text2xl)
        Spacer(minLength: 0)
        Text(Labels.sort).foregroundStyle(Look.text2).accessibilityHidden(true)
        Segments(Labels.sort, selection: Bindable(model.choices).sort) {
          Text("Curriculum Order").tag(Rules.CompetencySort.map)
          Text("Lowest First").tag(Rules.CompetencySort.lowest)
        }
        .labelsHidden()
        .fixedSize()
      }
      if tab.isEmpty {
        PartFoot(words: Labels.noCompetencies)
      } else {
        summary(tab)
        VStack(spacing: 0) {
          if !isNarrow { columns }
          ForEach(tab.groups, id: \.name) { group in
            if !group.name.isEmpty { folder(group) }
            ForEach(group.rows) { row in
              Look.border.frame(height: 1)
              CompetencyRowPart(row: row, inside: shown.inside.first { $0.id == row.id }, model: model)
            }
          }
        }
        .boxed()
        PartFoot(words: Labels.competenciesFoot)
      }
    }
  }

  private func summary(_ tab: Rules.CompetenciesTab) -> some View {
    Wrapping(across: Look.space6, down: 6, fillsLast: true) {
      if !tab.assessed.isEmpty { Text("\(Text(tab.assessed).bold()) \(tab.assessedWords)") }
      ForEach(tab.picks, id: \.label) { pick in
        HStack(spacing: Look.space2) {
          Text("\(Text(pick.label).foregroundStyle(Look.text2)) \(pick.name)")
          LevelPill(pick.badge)
        }
      }
      GoButton(Labels.howLevels) { model.openSettings("grading") }
        .font(.system(size: Look.textSm))
        .help(tab.method)
        .frame(maxWidth: .infinity, alignment: .trailing)
    }
    .font(.system(size: Look.textMd))
  }

  private var columns: some View {
    HStack(spacing: Look.space4) {
      Text(Labels.competency).frame(maxWidth: .infinity, alignment: .leading)
      HStack(spacing: 4) { ForEach(1..<5) { Text("\($0)").frame(maxWidth: .infinity) } }.frame(width: Column.scale)
      Text(Labels.level).frame(width: Column.level, alignment: .leading)
      HStack(spacing: 6) {
        // The scale's mark, explained.
        StartCaret().fill(Look.text).frame(width: 10, height: 5)
        Text(Labels.sinceStart)
      }
      .frame(width: Column.since, alignment: .leading)
      Text(Labels.evidence).frame(width: Column.evidence, alignment: .leading)
      Color.clear.frame(width: Column.arrow, height: 1)
    }
    .font(.system(size: Look.textSm, weight: .semibold))
    .foregroundStyle(Look.text2)
    .padding(.horizontal, Look.space4)
    .padding(.vertical, 10)
    .background(Look.bg)
    .accessibilityHidden(true)
  }

  @ViewBuilder private func folder(_ group: Rules.RowGroup) -> some View {
    Look.border.frame(height: 1)
    HStack(spacing: Look.space3) {
      VStack(alignment: .leading, spacing: 0) {
        PartTitle(group.name, size: Look.textXs, level: .h3)
        if !group.note.isEmpty { Text(group.note).font(.system(size: Look.textXs)) }
      }
      Spacer(minLength: 0)
      if let badge = group.badge { LevelPill(badge) }
    }
    .foregroundStyle(Look.text2)
    .padding(.horizontal, Look.space4)
    .padding(.vertical, 10)
    .background(Look.bg)
  }
}

/// A row that opens in place. One with no wording has nothing in it to open.
private struct CompetencyRowPart: View {
  let row: Rules.CompetencyRow
  let inside: Rules.OpenCompetency?
  let model: StudentModel
  @State private var isOver = false
  @Environment(\.isNarrowPage) private var isNarrow

  var body: some View {
    let isOpen = row.canOpen && model.visit.open.contains(row.id)
    VStack(spacing: 0) {
      if row.canOpen {
        Button {
          model.visit.toggle(row: row.id)
        } label: {
          about(isOpen).background(isOver ? Look.overlayHover : .clear).contentShape(.rect)
        }
        .buttonStyle(.bare)
        .onHover { isOver = $0 }
        .accessibilityLabel(said)
        .accessibilityValue(isOpen ? "expanded" : "collapsed")
      } else {
        about(false).accessibilityElement(children: .combine)
      }
      if isOpen, let inside { CompetencyInsidePart(row: row, inside: inside, model: model) }
    }
    .background(isOpen ? Look.bg : .clear)
    .overlay(alignment: .leading) { if isOpen { Look.active.frame(width: 3) } }
  }

  private var said: String {
    let words = [
      row.name, row.wording, row.isOverridden ? Labels.overridden : "", row.badge.text, row.moved, row.evidence,
    ]
    return words.filter { !$0.isEmpty }.joined(separator: ", ")
  }

  @ViewBuilder private func about(_ isOpen: Bool) -> some View {
    Group {
      if isNarrow {
        HStack(spacing: Look.space4) {
          VStack(alignment: .leading, spacing: Look.space2) {
            HStack {
              name
              level
            }
            LevelScaleBar(scale: row.scale)
            HStack {
              moved
              Spacer(minLength: 0)
              evidence
            }
          }
          arrow(isOpen)
        }
      } else {
        HStack(spacing: Look.space4) {
          name
          LevelScaleBar(scale: row.scale).frame(width: Column.scale)
          level.frame(width: Column.level, alignment: .trailing)
          moved.frame(width: Column.since, alignment: .leading)
          evidence.frame(width: Column.evidence, alignment: .leading)
          arrow(isOpen)
        }
      }
    }
    .padding(.horizontal, Look.space4)
    .padding(.vertical, 10)
    .frame(maxWidth: .infinity)
  }

  private var name: some View {
    VStack(alignment: .leading, spacing: 3) {
      Text(row.name).bold()
      if !row.wording.isEmpty { Text(row.wording) }
      if row.isOverridden {
        Text(Labels.overridden).font(.system(size: Look.textXs, weight: .semibold)).foregroundStyle(Look.link)
      }
    }
    .font(.system(size: Look.textMd))
    .multilineTextAlignment(.leading)
    .fixedSize(horizontal: false, vertical: true)
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  @ViewBuilder private var level: some View {
    if row.badge.level > 0 { LevelPill(row.badge) } else { Text(row.badge.text).foregroundStyle(Look.text2) }
  }

  private var moved: some View {
    Text(row.moved)
      .font(.system(size: Look.textMd, weight: row.way == .unknown ? .regular : .semibold))
      .foregroundStyle(row.way == .down ? Look.noticeText : row.way == .unknown ? Look.text2 : Look.text)
      .help(row.movedTip)
  }

  private var evidence: some View {
    Text(row.evidence).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
  }

  private func arrow(_ isOpen: Bool) -> some View {
    RowArrow(isOpen: isOpen, sign: "\u{25B6}\u{FE0E}", size: Look.text2xs).frame(width: Column.arrow).opacity(
      row.canOpen ? 1 : 0)
  }
}

/// The 1 to 4 scale: four cells filled to the level, with a mark where the first scores started. The words beside it say
/// the same, so VoiceOver passes it over (features/student/web/Scale.tsx).
struct LevelScaleBar: View {
  let scale: Rules.LevelScale

  private static let gap: CGFloat = 4

  var body: some View {
    HStack(spacing: Self.gap) {
      ForEach(scale.cells.indices, id: \.self) { at in
        GeometryReader { room in
          Look.segTrack.overlay(alignment: .leading) {
            Look.mark(scale.level).frame(width: room.size.width * scale.cells[at] / 100)
          }
        }
        .clipShape(.rect(cornerRadius: 3))
      }
    }
    .frame(height: 12)
    .overlay {
      if let start = scale.start {
        GeometryReader { room in
          // Where a fill would end at that level, but never outside the scale.
          let along = (room.size.width - 3 * Self.gap) * start.across + start.gaps * Self.gap
          VStack(spacing: 0) {
            StartCaret().fill(Look.text).frame(width: 10, height: 5)
            Look.text.frame(width: 2, height: 14)
          }
          .position(x: min(max(along, 1), room.size.width - 1), y: 2.5)
        }
      }
    }
    .accessibilityHidden(true)
  }
}

/// A small triangle pointing down.
private struct StartCaret: Shape {
  func path(in rect: CGRect) -> Path {
    Path { $0.addLines([rect.origin, CGPoint(x: rect.maxX, y: rect.minY), CGPoint(x: rect.midX, y: rect.maxY)]) }
  }
}
