import SwiftUI
import TeacherKit

private typealias Labels = Rules.NewAssessmentLabels

/// One of the form's own windows.
struct FormWindow: View {
  let window: NewAssessmentModel.Window
  let model: NewAssessmentModel

  var body: some View {
    switch window {
    case .competencies: ChooseCompetencies(model: model, chosen: model.shown.competencies?.chosen.map(\.id) ?? [])
    case .past: PastWork(model: model)
    case .wording: EditWording(model: model)
    case .rubric:
      RubricWindowSheet {
        await model.follow(isInWindow: true) { try await $0.formWindowSaved() } == "saved"
      }
      .talks(model.windowTalking)
    }
  }
}

/// Start From a Past Assessment: a search over the teacher's work in every class. Each class's shows as it loads.
private struct PastWork: View {
  let model: NewAssessmentModel
  @Environment(Desk.self) private var desk
  @Environment(\.dismiss) private var dismiss
  @State private var search = ""
  @State private var shown: Rules.FormPast?
  @State private var at = 0
  /// Goes up as another class loads.
  @State private var loaded = 0
  @FocusState private var isIn: Bool

  private struct Asked: Equatable {
    let search: String
    let loaded: Int
    let version: Int
  }

  private var rows: [Rules.PastRow] { (shown?.groups ?? []).flatMap(\.rows) }

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      Text(Labels.startPast).font(.system(size: Look.textXl, weight: .semibold)).accessibilityAddTraits(.isHeader)
      TextField(Labels.findPast, text: $search, prompt: Text(Labels.findPast))
        .labelsHidden()
        .textFieldStyle(.roundedBorder)
        .focused($isIn)
        .onKeyPress(.downArrow) { step(1) }
        .onKeyPress(.upArrow) { step(-1) }
        .onSubmit { if rows.indices.contains(at) { pick(rows[at]) } }
      ScrollViewReader { scroll in
        ScrollView { list }.onChange(of: at) { scroll.scrollTo(at) }
      }
      Button(Shared.cancel, role: .cancel) { dismiss() }
        .keyboardShortcut(.cancelAction)
        .frame(maxWidth: .infinity, alignment: .trailing)
    }
    .padding(EdgeInsets(top: Look.space4, leading: Look.space6, bottom: Look.space5, trailing: Look.space6))
    .frame(width: 520, height: 520)
    .onAppear { isIn = true }
    .task {
      for other in (try? await desk.door.readOtherClasses(model.classId)) ?? [] {
        try? await desk.door.lookInClass(other.id)
        loaded += 1
      }
    }
    .onChange(of: search) { at = 0 }
    .task(id: Asked(search: search, loaded: loaded, version: desk.version)) {
      let now = try? await desk.door.rules.readFormPast(search)
      if !Task.isCancelled, let now { shown = now }
    }
  }

  private var list: some View {
    LazyVStack(alignment: .leading, spacing: 0) {
      ForEach(Array((shown?.groups ?? []).enumerated()), id: \.offset) { index, group in
        let first = (shown?.groups ?? []).prefix(index).reduce(0) { $0 + $1.rows.count }
        ListHeading(words: group.name)
        ForEach(Array(group.rows.enumerated()), id: \.element.id) { offset, row in
          ListLine(isLit: first + offset == at) {
            pick(row)
          } content: {
            VStack(alignment: .leading, spacing: 0) {
              Text(row.title)
              Text(row.about).foregroundStyle(Look.text2)
            }
          }
          .id(first + offset)
        }
      }
      if let shown, shown.groups.isEmpty { Text(shown.none).foregroundStyle(Look.text2) }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.pastWork)
  }

  private func step(_ by: Int) -> KeyPress.Result {
    at = min(max(0, at + by), max(0, rows.count - 1))
    return .handled
  }

  /// It fills the form in, with its title chosen to type over.
  private func pick(_ row: Rules.PastRow) {
    model.start = nil
    model.change { try await $0.formStartedFrom(row.classId, id: row.id) }
    dismiss()
    model.askTitle()
  }
}

/// The teacher's own words for each level of the ticked competencies, kept for them in every class.
private struct EditWording: View {
  let model: NewAssessmentModel
  @Environment(Desk.self) private var desk
  @Environment(\.dismiss) private var dismiss
  @State private var written: [Rules.FormWording] = []

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      Text(Labels.editWording).font(.system(size: Look.textXl, weight: .semibold)).accessibilityAddTraits(.isHeader)
      FormNote(hint: Labels.aboutOwn)
      ScrollView {
        VStack(alignment: .leading, spacing: Look.space4) {
          ForEach($written, id: \.tagId) { $one in
            VStack(alignment: .leading, spacing: Look.space2) {
              Text(one.name).fontWeight(.semibold)
              ForEach($one.lines, id: \.level) { $line in
                FormField(label: line.name) {
                  TextField(
                    line.name, text: $line.text, prompt: Text(line.hint).foregroundStyle(Look.text3), axis: .vertical
                  )
                  .lineLimit(2...6)
                  .textFieldStyle(.roundedBorder)
                }
              }
            }
            .padding(Look.space3)
            .overlay { RoundedRectangle(cornerRadius: Look.radius).strokeBorder(Look.border) }
            .accessibilityElement(children: .contain)
            .accessibilityLabel(one.name)
          }
        }
      }
      HStack(spacing: Look.space2) {
        Spacer()
        Button(Shared.cancel, role: .cancel) { dismiss() }.keyboardShortcut(.cancelAction)
        Button(Labels.saveWording) {
          let kept = written
          model.change {
            try await $0.formWordingSaved(kept)
            return try await $0.readFormShown()
          }
          dismiss()
        }
        .buttonStyle(.borderedProminent)
        .keyboardShortcut(.return)
      }
    }
    .padding(EdgeInsets(top: Look.space4, leading: Look.space6, bottom: Look.space5, trailing: Look.space6))
    .frame(width: 720, height: 600)
    .task { written = (try? await desk.door.rules.readFormWording()) ?? [] }
  }
}
