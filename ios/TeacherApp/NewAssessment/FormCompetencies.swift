import FullVisionKit
import SwiftUI
import TeacherKit

private typealias Labels = Rules.NewAssessmentLabels

/// What it is linked to: the class's competencies, and BC's Core Competencies.
struct FormCompetencies: View {
  let form: NewForm

  var body: some View {
    if let linked = form.shown.competencies {
      Section {
        ForEach(linked.chosen) { one in
          Text(one.name)
            .deleteDisabled(linked.isFixed)
            .swipeActions {
              if !linked.isFixed {
                Button("Remove", role: .destructive) { form.did(.removeCompetency, one.id.rawValue) }
              }
            }
        }
        if !linked.isFixed {
          NavigationLink(Labels.chooseCompetencies) {
            ChooseCompetencies(form: form, chosen: linked.chosen.map(\.id))
          }
        }
      } header: {
        Text(Labels.competencies)
      } footer: {
        FormNote(problem: form.problem(at: "competencies"), hint: linked.note)
      }
    }
    Section {
      NavigationLink {
        List(form.shown.core, id: \.code) { core in
          TickRow(isOn: core.isOn) {
            form.did(.core, core.code)
          } label: {
            Text(core.name)
          }
        }
        .navigationTitle(Labels.coreCompetencies)
        .navigationBarTitleDisplayMode(.inline)
      } label: {
        let on = form.shown.core.filter(\.isOn)
        ChosenLine(Labels.coreCompetencies, on.map(\.name).joined(separator: ", "))
      }
    }
  }
}

/// Ticks the class's competencies. Each tick is on the form at once, as Apple's own lists are.
private struct ChooseCompetencies: View {
  let form: NewForm
  @State var chosen: [Door.CompetencyId]
  @State private var search = ""
  @State private var shown: Rules.FormChoosing?

  var body: some View {
    List {
      ForEach(shown?.folders ?? [], id: \.key) { folder in
        Section([folder.course, folder.name].filter { !$0.isEmpty }.joined(separator: " · ")) {
          ForEach(folder.ones) { one in
            TickRow(isOn: chosen.contains(one.id)) {
              toggle(one.id)
            } label: {
              VStack(alignment: .leading, spacing: 2) {
                Text("\(Text(one.code).bold()) \(one.name)")
                if !one.wording.isEmpty, one.wording != one.name {
                  Text(one.wording).font(.footnote).foregroundStyle(Color.ink2)
                }
              }
            }
          }
        }
      }
    }
    .overlay {
      if shown?.folders.isEmpty == true { ContentUnavailableView(Labels.noMatch, systemImage: "magnifyingglass") }
    }
    .searchable(text: $search, placement: .navigationBarDrawer(displayMode: .always), prompt: Labels.findExample)
    .navigationTitle(Labels.chooseCompetencies)
    .navigationBarTitleDisplayMode(.inline)
    .task(id: search) {
      let now = try? await form.rules.readFormChoosing(search, ticked: chosen)
      if !Task.isCancelled, let now { shown = now }
    }
  }

  private func toggle(_ id: Door.CompetencyId) {
    if chosen.contains(id) { chosen.removeAll { $0 == id } } else { chosen.append(id) }
    form.did(.competencies, chosen.map(\.rawValue).joined(separator: ","))
  }
}
