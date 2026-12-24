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

/// What it is linked to: the class's competencies, and BC's Core Competencies (web/Competencies.tsx).
struct FormCompetencies: View {
  let model: NewAssessmentModel

  var body: some View {
    Section(Labels.competencies) {
      if let linked = model.shown.competencies {
        VStack(alignment: .leading, spacing: Look.space2) {
          Wrapping(across: 6, down: 6) {
            ForEach(linked.chosen) { chip($0, isFixed: linked.isFixed) }
            if !linked.isFixed { Button("+ \(Labels.chooseCompetencies)") { model.window = .competencies } }
          }
          FormNote(problem: model.problem(at: "competencies"), hint: linked.note)
        }
      }
      VStack(alignment: .leading, spacing: Look.space2) {
        Text(Labels.coreCompetencies)
        Wrapping(across: 6, down: 6) {
          ForEach(model.shown.core, id: \.code) { core in
            PressChip(name: core.name, isOn: core.isOn, colour: Look.given(core.colour).map { Color(nsColor: $0) }) {
              model.did(.core, core.code)
            }
            .help(core.tip)
          }
        }
      }
    }
  }

  @ViewBuilder private func chip(_ one: Rules.ChosenCompetency, isFixed: Bool) -> some View {
    if isFixed {
      Chip(words: one.name, ink: Look.link, fill: Look.activeLight).help(one.tip)
    } else {
      Button {
        model.did(.removeCompetency, one.id.rawValue)
      } label: {
        HStack(spacing: Look.space1) {
          Text(one.name).lineLimit(1)
          Image(systemName: "xmark").imageScale(.small)
        }
        .font(.system(size: Look.textSm, weight: .semibold))
        .foregroundStyle(Look.link)
        .padding(.horizontal, Look.space2)
        .frame(height: 24)
        .background(Look.activeLight, in: .rect(cornerRadius: Look.radiusSm))
      }
      .buttonStyle(.plain)
      .help(one.tip)
      .accessibilityLabel("\(Shared.remove) \(one.name)")
    }
  }
}

/// Ticks the class's competencies in a window, as a list or as codes. Done keeps the ticks; Cancel and Escape leave them as
/// they were (web/ChooseCompetencies.tsx).
private struct ChooseCompetencies: View {
  private struct Asked: Equatable {
    let version: Int
    let search: String
    let chosen: [Door.CompetencyId]
  }

  let model: NewAssessmentModel
  @State var chosen: [Door.CompetencyId]
  @Environment(Desk.self) private var desk
  @Environment(\.dismiss) private var dismiss
  @State private var search = ""
  @State private var shown: Rules.FormChoosing?
  @State private var pointed: Rules.ChoosingOne?
  @FocusState private var isSearching: Bool

  var body: some View {
    VStack(spacing: 0) {
      head.padding(Look.space4)
      Divider()
      ScrollView {
        VStack(alignment: .leading, spacing: Look.space4) {
          ForEach(shown?.folders ?? [], id: \.key) { folder($0) }
          if shown?.folders.isEmpty == true { Text(Labels.noMatch).foregroundStyle(Look.text2) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(Look.space4)
      }
      if shown?.view == .codes { whole }
      Divider()
      HStack {
        Spacer()
        // Escape clears the search first.
        Button(Shared.cancel, role: .cancel) { if search.isEmpty { dismiss() } else { search = "" } }
          .keyboardShortcut(.cancelAction)
        Button(Labels.done) {
          model.did(.competencies, chosen.map(\.rawValue).joined(separator: ","))
          dismiss()
        }
        .buttonStyle(.borderedProminent)
        .keyboardShortcut(.return)
      }
      .padding(Look.space4)
    }
    .frame(width: 740, height: 600)
    .onAppear { isSearching = true }
    .task(id: Asked(version: desk.version, search: search, chosen: chosen)) {
      let now = try? await desk.door.rules.readFormChoosing(search, ticked: chosen)
      if !Task.isCancelled, let now { shown = now }
    }
  }

  private var head: some View {
    HStack(spacing: Look.space3) {
      Text(Labels.chooseCompetencies).font(.system(size: Look.textLg, weight: .bold)).accessibilityAddTraits(.isHeader)
      Text(shown?.count ?? "").foregroundStyle(Look.text2)
      Spacer(minLength: 0)
      Picker(
        Labels.choosingView,
        selection: Binding {
          shown?.view ?? .list
        } set: { view in
          Task { try? await desk.door.setChoosingView(view) }
        }
      ) {
        Text(Labels.asList).tag(Door.ChoosingView.list)
        Text(Labels.asCodes).tag(Door.ChoosingView.codes)
      }
      .pickerStyle(.segmented).labelsHidden().fixedSize()
      TextField(Labels.findCompetency, text: $search, prompt: Text(Labels.findExample))
        .textFieldStyle(.roundedBorder)
        .labelsHidden()
        .frame(width: 220)
        .focused($isSearching)
        // Return ticks the first one found.
        .onSubmit { if !search.isEmpty, let first = shown?.folders.first?.ones.first { toggle(first.id) } }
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
  private func folder(_ folder: Rules.ChoosingGroup) -> some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      if !folder.course.isEmpty { Text(folder.course).font(.system(size: Look.textMd, weight: .bold)) }
      Toggle(sources: folder.ones.map { has($0.id) }, isOn: \.self) {
        Text(folder.name).font(.system(size: Look.textMd, weight: .semibold))
      }
      .help(folder.tip)
      if shown?.view == .codes {
        Wrapping(across: 6, down: 6) {
          ForEach(folder.ones) { one in
            PressChip(name: "\(one.code) \(one.name)", isOn: chosen.contains(one.id)) { toggle(one.id) }
              .onHover { if $0 { pointed = one } }
          }
        }
      } else {
        ForEach(folder.ones, content: line)
      }
    }
    .toggleStyle(.checkbox)
  }

  private func line(_ one: Rules.ChoosingOne) -> some View {
    VStack(alignment: .leading, spacing: 2) {
      Toggle(isOn: has(one.id)) {
        Text("\(Text(one.code).bold()) \(one.name) \(Text(one.wording).foregroundStyle(Look.text2))")
          .fixedSize(horizontal: false, vertical: true)
      }
      if !one.statements.isEmpty {
        DisclosureGroup(Labels.iCan) { statements(one) }.font(.callout).padding(.leading, Look.space5)
      }
    }
    .padding(.leading, Look.space3)
    .overlay(alignment: .leading) {
      Rectangle().fill(Look.given(one.colour).map { Color(nsColor: $0) } ?? Look.border).frame(width: 3)
    }
    .padding(.leading, Look.space4)
  }

  private func statements(_ one: Rules.ChoosingOne) -> some View {
    VStack(alignment: .leading, spacing: 2) {
      ForEach(one.statements, id: \.self) { Text("• \($0)").fixedSize(horizontal: false, vertical: true) }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  /// The whole of the one pointed at.
  private var whole: some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      if let one = pointed {
        HStack(spacing: Look.space2) {
          Text("\(one.code) \(one.name)").bold()
          Text(one.used).foregroundStyle(Look.text2)
        }
        Text(one.wording.isEmpty ? one.name : one.wording)
        statements(one)
      } else {
        Text(Labels.pointAt).foregroundStyle(Look.text2)
      }
    }
    .padding(Look.space3)
    .frame(maxWidth: .infinity, minHeight: 110, alignment: .topLeading)
    .background(Look.surface2)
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
    VStack(alignment: .leading, spacing: Look.space3) {
      Text(Labels.startPast).font(.system(size: Look.textLg, weight: .bold)).accessibilityAddTraits(.isHeader)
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
    .padding(Look.space5)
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
    LazyVStack(alignment: .leading, spacing: 2) {
      ForEach(Array((shown?.groups ?? []).enumerated()), id: \.offset) { index, group in
        let first = (shown?.groups ?? []).prefix(index).reduce(0) { $0 + $1.rows.count }
        Text(group.name).font(.system(size: Look.textXs, weight: .semibold)).foregroundStyle(Look.text2)
          .padding(.top, Look.space2)
        ForEach(Array(group.rows.enumerated()), id: \.element.id) { offset, row in
          Button {
            pick(row)
          } label: {
            HStack {
              Text(row.title).lineLimit(1)
              Spacer(minLength: Look.space2)
              Text(row.about).foregroundStyle(Look.text2).fixedSize()
            }
            .padding(6)
            .background(first + offset == at ? Look.activeLight : .clear, in: .rect(cornerRadius: Look.radiusSm))
            .contentShape(.rect)
          }
          .buttonStyle(.plain)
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
    VStack(alignment: .leading, spacing: Look.space3) {
      Text(Labels.editWording).font(.system(size: Look.textLg, weight: .bold)).accessibilityAddTraits(.isHeader)
      Text(Labels.aboutOwn).foregroundStyle(Look.text2).fixedSize(horizontal: false, vertical: true)
      ScrollView {
        VStack(alignment: .leading, spacing: Look.space4) {
          ForEach($written, id: \.tagId) { $one in
            VStack(alignment: .leading, spacing: Look.space2) {
              Text(one.name).bold()
              ForEach($one.lines, id: \.level) { $line in
                VStack(alignment: .leading, spacing: 2) {
                  Text(line.name).font(.callout)
                  TextField(
                    line.name, text: $line.text, prompt: Text(line.hint).foregroundStyle(Look.text3), axis: .vertical
                  )
                  .labelsHidden()
                  .lineLimit(2...6)
                  .textFieldStyle(.roundedBorder)
                }
              }
            }
          }
        }
      }
      HStack {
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
    .padding(Look.space5)
    .frame(width: 720, height: 600)
    .task { written = (try? await desk.door.rules.readFormWording()) ?? [] }
  }
}
