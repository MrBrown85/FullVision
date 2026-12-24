import SwiftUI
import TeacherKit

private typealias Labels = Rules.NewAssessmentLabels

/// How it is scored, with only what that needs (features/new-assessment/web/Scoring.tsx).
struct AssessmentScoring: View {
  @Bindable var model: NewAssessmentModel

  private static let common = ["10", "25", "50", "100"]

  var body: some View {
    let shown = model.shown
    Section(Labels.scoring) {
      Picker(
        Labels.scoring,
        selection: Binding {
          model.draft.scoring
        } set: {
          (model.draft.scoring, model.draft.isAsLast) = ($0, false)
        }
      ) {
        ForEach(shown.ways) { Text($0.name).tag($0.id) }
      }
      .pickerStyle(.segmented)
      .labelsHidden()
      if model.draft.isAsLast { FormNote(hint: Labels.asLast) }
      switch model.draft.scoring {
      case .rubric: rubric(shown)
      case .points: points(shown)
      case .complete, .competencies: EmptyView()
      }
    }
  }

  private func rubric(_ shown: Rules.FormShown) -> some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      Picker(Labels.rubric, selection: $model.draft.rubricId) {
        Text(Labels.noRubric).tag(Door.RubricId?.none)
        ForEach(shown.rubrics) { Text($0.name).tag(Optional($0.id)) }
      }
      .onChange(of: model.draft.rubricId) { model.touched(.rubric) }
      FormNote(
        problem: model.problem(at: .rubric), hint: shown.isWhole && shown.rubrics.isEmpty ? Labels.noRubrics : "")
      if let last = shown.lastRubric {
        HStack(spacing: Look.space1) {
          Text("\(Labels.lastUsed) \(Text(last.name).bold())").foregroundStyle(Look.text2)
          Button(Labels.useAgain) { model.draft.rubricId = last.id }.buttonStyle(.plain).foregroundStyle(Look.link)
        }
        .font(.callout)
      }
    }
  }

  private func points(_ shown: Rules.FormShown) -> some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      HStack(spacing: Look.space3) {
        TextField(Labels.maxPoints, text: $model.draft.points).frame(maxWidth: 220)
        Picker(
          Labels.commonPoints,
          selection: Binding {
            shown.points
          } set: {
            model.draft.points = $0
          }
        ) {
          ForEach(Self.common, id: \.self) { Text($0).tag($0) }
        }
        .pickerStyle(.segmented)
        .labelsHidden()
        .fixedSize()
      }
      FormNote(problem: model.problem(at: .points))
    }
    .onChange(of: model.draft.points) { model.touched(.points) }
  }
}

/// The competencies it is linked to. A rubric that scores some decides them.
struct AssessmentCompetencies: View {
  @Bindable var model: NewAssessmentModel
  @State private var isChoosing = false

  var body: some View {
    let shown = model.shown
    Section(Labels.competencies) {
      VStack(alignment: .leading, spacing: Look.space2) {
        Wrapping(across: 6, down: 6) {
          ForEach(shown.chosen) { chip($0, isFixed: shown.isFromRubric) }
          if !shown.isFromRubric { Button("+ \(Labels.chooseCompetencies)") { isChoosing = true } }
        }
        FormNote(
          problem: model.problem(at: .competencies),
          hint: shown.isFromRubric ? Labels.fromRubric : shown.countsTowardNone ? Labels.countsTowardNone : "")
      }
    }
    .onChange(of: model.draft.competencyIds) { model.touched(.competencies) }
    .sheet(isPresented: $isChoosing) {
      ChooseCompetencies(classId: model.classId, chosen: model.draft.competencyIds) {
        model.draft.competencyIds = $0
      }
    }
  }

  @ViewBuilder private func chip(_ one: Door.Choosable, isFixed: Bool) -> some View {
    let name = "\(one.code) \(one.name)"
    if isFixed {
      Chip(words: name, ink: Look.link, fill: Look.activeLight)
    } else {
      Button {
        model.draft.competencyIds.removeAll { $0 == one.id }
      } label: {
        HStack(spacing: Look.space1) {
          Text(name).lineLimit(1)
          Image(systemName: "xmark").imageScale(.small)
        }
        .font(.system(size: Look.textSm, weight: .semibold))
        .foregroundStyle(Look.link)
        .padding(.horizontal, Look.space2)
        .frame(height: 24)
        .background(Look.activeLight, in: .rect(cornerRadius: Look.radiusSm))
      }
      .buttonStyle(.plain)
      .help("\(Rules.ObservationsLabels.remove) \(name)")
      .accessibilityLabel("\(Rules.ObservationsLabels.remove) \(name)")
    }
  }
}

/// Ticks the class's competencies in a window. Done keeps the ticks; Cancel and Escape leave them as they were.
private struct ChooseCompetencies: View {
  private struct Asked: Equatable {
    let version: Int
    let search: String
    let chosen: [Door.CompetencyId]
  }

  let classId: Door.ClassId
  @State var chosen: [Door.CompetencyId]
  let done: ([Door.CompetencyId]) -> Void
  @Environment(Desk.self) private var desk
  @Environment(\.dismiss) private var dismiss
  @State private var search = ""
  @State private var shown: Rules.Choosing?
  @FocusState private var isSearching: Bool

  var body: some View {
    VStack(spacing: 0) {
      HStack(spacing: Look.space3) {
        Text(Labels.chooseCompetencies).font(.system(size: Look.textLg, weight: .bold)).accessibilityAddTraits(
          .isHeader)
        Text(shown?.count ?? "").foregroundStyle(Look.text2)
        Spacer(minLength: 0)
        TextField(Labels.findCompetency, text: $search, prompt: Text(Labels.findExample))
          .textFieldStyle(.roundedBorder)
          .labelsHidden()
          .frame(width: 240)
          .focused($isSearching)
          // Return ticks the first one found.
          .onSubmit { if !search.isEmpty, let first = shown?.folders.first?.competencies.first { toggle(first.id) } }
      }
      .padding(Look.space4)
      Divider()
      ScrollView {
        LazyVStack(alignment: .leading, spacing: Look.space4) {
          ForEach(shown?.folders ?? [], id: \.id) { folder($0) }
          if shown?.folders.isEmpty == true { Text(Labels.noMatch).foregroundStyle(Look.text2) }
        }
        .padding(Look.space4)
      }
      Divider()
      HStack {
        Spacer()
        // Escape clears the search first.
        Button(Shared.cancel, role: .cancel) { if search.isEmpty { dismiss() } else { search = "" } }
          .keyboardShortcut(.cancelAction)
        Button(Labels.done) {
          done(chosen)
          dismiss()
        }
        .buttonStyle(.borderedProminent)
        .keyboardShortcut(.return)
      }
      .padding(Look.space4)
    }
    .frame(width: 720, height: 560)
    .onAppear { isSearching = true }
    .task(id: Asked(version: desk.version, search: search, chosen: chosen)) {
      let now = try? await desk.door.rules.readChoosing(classId, search: search, chosen: chosen)
      if !Task.isCancelled, let now { shown = now }
    }
  }

  private func toggle(_ id: Door.CompetencyId) { has(id).wrappedValue.toggle() }

  private func has(_ id: Door.CompetencyId) -> Binding<Bool> {
    Binding {
      chosen.contains(id)
    } set: { isOn in
      chosen.removeAll { $0 == id }
      if isOn { chosen.append(id) }
    }
  }

  /// A folder's own tick is for those of it on screen: a search never ticks one it hides.
  private func folder(_ folder: Rules.ChoosingFolder) -> some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      Toggle(sources: folder.competencies.map { has($0.id) }, isOn: \.self) {
        Text(folder.name).font(.system(size: Look.textMd, weight: .semibold))
      }
      ForEach(folder.competencies) { one in
        Toggle(isOn: has(one.id)) {
          HStack(alignment: .firstTextBaseline, spacing: Look.space2) {
            Text(one.code).bold()
            Text(one.name)
            if one.wording != one.name { Text(one.wording).foregroundStyle(Look.text2).lineLimit(2) }
          }
        }
        .padding(.leading, Look.space3)
        .overlay(alignment: .leading) {
          Rectangle().fill(Look.given(one.colour).map { Color(nsColor: $0) } ?? Look.border).frame(width: 3)
        }
        .padding(.leading, Look.space4)
      }
    }
    .toggleStyle(.checkbox)
  }
}
