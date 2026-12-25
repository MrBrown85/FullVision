import SwiftUI
import TeacherKit

private typealias Labels = Rules.NewAssessmentLabels

/// What it is linked to: the class's competencies, and BC's Core Competencies (web/Competencies.tsx).
struct FormCompetencies: View {
  let model: NewAssessmentModel

  var body: some View {
    FormCard(title: Labels.competencies) {
      if let linked = model.shown.competencies {
        VStack(alignment: .leading, spacing: Look.space2) {
          Wrapping(across: Look.space2, down: Look.space2) {
            ForEach(linked.chosen) { one in
              PickedChip(
                name: one.name, isLink: !linked.isFixed,
                remove: linked.isFixed ? nil : { model.did(.removeCompetency, one.id.rawValue) }
              )
              .help(one.tip)
            }
            if !linked.isFixed { AddChip(name: Labels.chooseCompetencies) { model.window = .competencies } }
          }
          FormNote(problem: model.problem(at: "competencies"), hint: linked.note)
        }
      }
      VStack(alignment: .leading, spacing: Look.space2) {
        FormLabel(words: Labels.coreCompetencies)
        Wrapping(across: Look.space2, down: Look.space2) {
          ForEach(model.shown.core, id: \.code) { core in
            CoreChip(core: core) { model.did(.core, core.code) }.help(core.tip)
          }
        }
      }
      .accessibilityElement(children: .contain)
      .accessibilityLabel(Labels.coreCompetencies)
    }
  }
}

/// One of BC's Core Competencies, with its own colour's dot (web/Core.module.css).
private struct CoreChip: View {
  let core: Rules.CoreShown
  let press: () -> Void
  @State private var isOver = false

  var body: some View {
    let dot = Look.given(core.colour).map { Color(nsColor: $0) } ?? Look.text3
    Button(action: press) {
      HStack(spacing: Look.space1) {
        Circle().fill(core.isOn ? Look.onFill : dot).frame(width: 8, height: 8)
        // Holds the room its bold needs, so pressing one moves nothing beside it.
        Text(core.name).fontWeight(.semibold).hidden().overlay {
          Text(core.name).fontWeight(core.isOn ? .semibold : .medium)
        }
      }
      .font(.system(size: Look.textBase))
      .foregroundStyle(core.isOn ? Look.onFill : isOver ? Look.text : Look.text2)
      .padding(.horizontal, Look.space3)
      .padding(.vertical, Look.space2)
      .background(
        core.isOn ? Look.activeFill : isOver ? Look.overlayPressed : Look.dividerSubtle,
        in: .rect(cornerRadius: Look.radiusSm)
      )
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .onHover { isOver = $0 }
    .accessibilityLabel(core.name)
    .accessibilityAddTraits(core.isOn ? .isSelected : [])
  }
}
