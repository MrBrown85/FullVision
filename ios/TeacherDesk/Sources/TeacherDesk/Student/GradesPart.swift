import SwiftUI
import TeacherKit

private typealias Labels = Rules.StudentLabels

/// How the student's grade is made up, and every piece of work in it (features/student/web/Grades.tsx).
struct GradesPart: View {
  let shown: Rules.GradesOpen
  let model: StudentModel
  let studentId: Door.StudentId
  @Environment(\.isNarrowPage) private var isNarrow

  var body: some View {
    let tab = shown.tab
    VStack(alignment: .leading, spacing: Look.space4) {
      HStack {
        PartTitle(Labels.grades, size: Look.text2xl)
        Spacer()
        GoButton(Labels.openInGradebook, model.openGradebook).font(.system(size: Look.textSm))
      }
      course(tab)
      controls(tab)
      ForEach(tab.groups) { group($0) }
      ForEach(tab.rubrics) { RubricTablePart(table: $0) }
      if !tab.empty.isEmpty {
        Text(tab.empty).foregroundStyle(Look.text2).padding(Look.space4)
      }
      PartFoot(words: Labels.gradesFoot)
    }
  }

  /// The grade, and a bar with a part for each category, as wide as its weight and filled to its grade.
  private func course(_ tab: Rules.GradesTab) -> some View {
    let parts =
      isNarrow
      ? AnyLayout(VStackLayout(alignment: .leading, spacing: Look.space5)) : AnyLayout(HStackLayout(spacing: 40))
    return parts {
      VStack(alignment: .leading, spacing: 6) {
        label(Labels.courseGrade)
        LevelPill(tab.grade, size: Look.text2xl)
      }
      .fixedSize()
      .accessibilityElement(children: .combine)
      if !tab.parts.isEmpty { GradeBar(parts: tab.parts, said: tab.said) }
    }
    .padding(Look.space5)
    .frame(maxWidth: .infinity, alignment: .leading)
    .boxed()
  }

  private func label(_ words: String) -> some View {
    Text(words).font(.system(size: Look.textSm, weight: .semibold)).foregroundStyle(Look.text2)
  }

  private func controls(_ tab: Rules.GradesTab) -> some View {
    @Bindable var choices = model.choices
    return Wrapping(across: Look.space4, down: Look.space2, fillsLast: choices.groupBy.hasAverage) {
      HStack(spacing: Look.space2) {
        QuietLabel(Labels.groupBy)
        Segments(Labels.groupBy, selection: $choices.groupBy) {
          Text(Labels.category).tag(Rules.GradesGrouping.category)
          Text(Labels.unit).tag(Rules.GradesGrouping.module)
          Text(Labels.type).tag(Rules.GradesGrouping.type)
          Text(Labels.rubric).tag(Rules.GradesGrouping.rubric)
          Text(Labels.date).tag(Rules.GradesGrouping.date)
        }
        .labelsHidden()
      }
      .fixedSize()
      ShowChips(chips: pieceChips { tab.counts[$0] }, chosen: choices.filter) { choices.filter = $0 }
      if choices.groupBy.hasAverage {
        Toggle(Labels.showClassAverage, isOn: $choices.withClass)
          .toggleStyle(.houseTick)
          .font(.system(size: Look.textSm))
          .frame(minHeight: 24)
          .frame(maxWidth: .infinity, alignment: .trailing)
      }
    }
  }

  private func group(_ group: Rules.GradeGroup) -> some View {
    VStack(spacing: 0) {
      HStack(spacing: Look.space4) {
        VStack(alignment: .leading, spacing: 2) {
          PartTitle(group.name, size: Look.textLg, level: .h3)
          if !group.about.isEmpty {
            let missing = Text(group.missing).fontWeight(.semibold).foregroundStyle(Look.noticeText)
            Text(group.missing.isEmpty ? "\(group.about)" : "\(group.about) · \(missing)")
              .font(.system(size: Look.textSm))
              .foregroundStyle(Look.text2)
          }
        }
        Spacer(minLength: 0)
        if !group.classGrade.isEmpty {
          Text(group.classGrade).font(.system(size: Look.textMd)).foregroundStyle(Look.text2)
        }
        if let grade = group.grade { LevelPill(grade) }
      }
      .padding(.horizontal, Look.space4)
      .padding(.vertical, Look.space3)
      .background(Look.bg)
      if group.rows.isEmpty {
        Look.border.frame(height: 1)
        Text(Labels.nothingPasses)
          .foregroundStyle(Look.text2)
          .padding(Look.space4)
          .frame(maxWidth: .infinity, alignment: .leading)
      }
      ForEach(group.rows) { piece in
        Look.border.frame(height: 1)
        PieceRowPart(
          piece: piece, inside: model.visit.openPiece == piece.id ? shown.inside : nil, model: model,
          studentId: studentId)
      }
    }
    .boxed()
    .accessibilityElement(children: .contain)
    .accessibilityLabel(group.name)
  }
}

extension Rules.GradesGrouping {
  /// A month has no grade, and a rubric's table has none of the class's.
  fileprivate var hasAverage: Bool { self != .rubric && self != .date }
}

/// A part for each category, as wide as its weight.
private struct GradeBar: View {
  let parts: [Rules.GradePart]
  let said: String

  var body: some View {
    WeightedRow(weights: parts.map(\.weight), gap: Look.space4) {
      ForEach(parts) { part in
        VStack(alignment: .leading, spacing: 0) {
          FilledTrack(fill: part.fill, level: part.level, height: 16).padding(.bottom, 6)
          // Its figure at the right of its bar, or under its name on a narrow one.
          ViewThatFits(in: .horizontal) {
            HStack(spacing: Look.space2) {
              Text(part.name)
              Spacer(minLength: 0)
              Text(part.text).bold()
            }
            VStack(alignment: .leading, spacing: 0) {
              Text(part.name).fixedSize(horizontal: false, vertical: true)
              Text(part.text).bold()
            }
          }
          .font(.system(size: Look.textBase))
          Text(part.share).font(.system(size: Look.textXs)).foregroundStyle(Look.text2)
            .fixedSize(horizontal: false, vertical: true)
        }
        .frame(maxWidth: .infinity, alignment: .topLeading)
        .help("\(part.name) \(part.text)\n\(part.share)")
      }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(said)
  }
}

/// Lays its parts side by side over the width there is, each as wide as its weight.
struct WeightedRow: Layout {
  let weights: [Double]
  let gap: CGFloat
  /// What each has before the rest is shared out.
  var least: [CGFloat] = []

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let wide = proposal.replacingUnspecifiedDimensions(by: CGSize(width: 480, height: 0)).width
    let tall = zip(subviews, widths(in: wide)).map { $0.sizeThatFits(.init(width: $1, height: nil)).height }.max()
    return CGSize(width: wide, height: tall ?? 0)
  }

  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
    var x = bounds.minX
    for (part, wide) in zip(subviews, widths(in: bounds.width)) {
      part.place(at: CGPoint(x: x, y: bounds.minY), proposal: .init(width: wide, height: bounds.height))
      x += wide + gap
    }
  }

  private func widths(in wide: CGFloat) -> [CGFloat] {
    let room = max(wide - gap * CGFloat(max(weights.count - 1, 0)) - least.reduce(0, +), 0)
    let all = max(weights.reduce(0, +), 1)
    return weights.indices.map { room * weights[$0] / all + (least.isEmpty ? 0 : least[$0]) }
  }
}
