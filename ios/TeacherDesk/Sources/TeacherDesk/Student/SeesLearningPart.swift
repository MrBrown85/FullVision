import SwiftUI
import TeacherKit

private typealias Labels = Rules.StudentLabels

/// The student's own confidence beside the teacher's level, competency by competency
/// (features/student/web/SeesLearning.tsx).
struct SeesLearningPart: View {
  let sees: Rules.SeesLearning
  let model: StudentModel

  var body: some View {
    let count = sees.unrated.count
    if !sees.rated.isEmpty || count > 0 {
      VStack(alignment: .leading, spacing: Look.space2) {
        PartTitle("How \(model.name) Sees Their Learning", level: .h3)
        Text("\(model.name)’s own rating beside your level. A gap is something to talk about.")
          .foregroundStyle(Look.text2)
        if !sees.rated.isEmpty || !sees.isFolded {
          line(Text(Labels.competency), Text("\(model.name) Says"), Text(Labels.yourLevel), Text(""))
            .font(.system(size: Look.textSm, weight: .semibold))
            .foregroundStyle(Look.text2)
          rows(sees.isFolded ? sees.rated : sees.rated + sees.unrated)
        }
        if sees.isFolded {
          DisclosureGroup(isExpanded: Bindable(model.visit).isUnratedOpen) {
            rows(sees.unrated).padding(.top, Look.space2)
          } label: {
            Text("\(count) \(count == 1 ? "competency" : "competencies") not rated yet").fontWeight(.semibold)
          }
          .disclosureGroupStyle(Folded(ink: Look.link))
          .padding(.vertical, Look.space2)
        }
      }
    }
  }

  private func rows(_ those: [Rules.SeesRow]) -> some View {
    VStack(spacing: 0) {
      ForEach(those) { row in
        Look.border.frame(height: 1)
        line(
          Text(row.name).fontWeight(.semibold), said(row.step, row.stepName, isOwn: true),
          said(row.level, row.levelText, isOwn: false),
          Text(row.note)
            .fontWeight(row.isApart ? .semibold : .regular)
            .foregroundStyle(row.isApart ? Look.noticeText : Look.text2)
        )
        .padding(.vertical, 10)
        .accessibilityElement(children: .combine)
      }
    }
    .font(.system(size: Look.textBase))
  }

  private func line(_ name: some View, _ said: some View, _ level: some View, _ note: some View) -> some View {
    HStack(alignment: .top, spacing: Look.space3) {
      name.frame(maxWidth: .infinity, alignment: .leading)
      said.frame(width: 160, alignment: .leading)
      level.frame(width: 160, alignment: .leading)
      note.frame(maxWidth: .infinity, alignment: .leading)
    }
    .fixedSize(horizontal: false, vertical: true)
  }

  /// Four cells and what they say. The student's own are outlines, so they are never read as a level.
  private func said(_ filled: Double, _ words: String, isOwn: Bool) -> some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      if isOwn || filled > 0 {
        HStack(spacing: Look.space1) {
          ForEach(1..<5) { cell in
            let shape = RoundedRectangle(cornerRadius: 3)
            let isOn = Double(cell) <= filled
            if isOwn {
              shape.strokeBorder(isOn ? Look.text : Look.border, lineWidth: 2)
            } else {
              shape.fill(isOn ? Look.mark(filled) : Look.segTrack)
            }
          }
        }
        .frame(width: 140, height: 12)
        .accessibilityHidden(true)
      }
      Text(words)
    }
  }
}
