import FullVisionKit
import SwiftUI
import TeacherKit

private typealias Labels = Rules.NewAssessmentLabels

/// A rubric written on the phone: its name, its criteria, what each is linked to and what every level says.
struct WriteRubric: View {
  let form: NewForm
  @Environment(\.dismiss) private var dismiss
  /// Save was tapped with no name.
  @State private var isNameless = false

  var body: some View {
    Form {
      if let blank = form.shown.scoring.blank {
        name(blank)
        ForEach(blank.rows) { criterion($0, blank) }
        Section {
          Button("Add Criterion", systemImage: "plus") { form.write(.addRow) }
          if blank.hasFromCompetency {
            NavigationLink("Add From Competency") {
              PickTag(form: form, row: "new", taken: []) { form.write(.fromCompetency, $0.rawValue) }
            }
          }
        }
      }
    }
    .scrollDismissesKeyboard(.interactively)
    .navigationTitle(Labels.rubric)
    .navigationBarTitleDisplayMode(.inline)
    .navigationBarBackButtonHidden()
    .toolbar {
      ToolbarItem(placement: .cancellationAction) { Button("Cancel") { Task { await leave() } } }
      ToolbarItem(placement: .confirmationAction) { Button(Labels.saveRubric) { Task { await save() } } }
    }
    .task { if form.shown.scoring.blank == nil { form.change { try await $0.formBlankOpened() } } }
  }

  private func name(_ blank: Rules.EditorShown) -> some View {
    Section {
      FormBox(form: form, label: Labels.rubricName, saved: blank.name) { form.write(.name, $0) }.font(.headline)
      Picker(
        Labels.style,
        selection: Binding {
          blank.style
        } set: {
          form.write(.style, $0.rawValue)
        }
      ) {
        Text("Standard").tag(Door.RubricStyle.standard)
        // Its checkboxes and comments are written on a computer.
        if blank.style == .advanced { Text("Advanced").tag(Door.RubricStyle.advanced) }
        Text("Single-Point").tag(Door.RubricStyle.singlePoint)
      }
    } footer: {
      FormNote(problem: isNameless && isEmpty(blank) ? Labels.needsName : "")
    }
  }

  private func criterion(_ row: Rules.EditorRow, _ blank: Rules.EditorShown) -> some View {
    Section {
      FormBox(form: form, label: Labels.criterionName, saved: row.isUnnamed ? "" : row.name) {
        form.write(.rowName, $0, row: row.id)
      }
      .font(.headline)
      NavigationLink {
        PickTag(form: form, row: row.id.rawValue, taken: row.tags.map(\.id)) { tag in
          form.write(row.tags.contains { $0.id == tag } ? .untag : .tag, tag.rawValue, row: row.id)
        }
      } label: {
        ChosenLine(Labels.competencies, row.tags.map(\.name).joined(separator: ", "))
      }
      ForEach(row.cells, id: \.key) { cell in
        let head = blank.heads.first { $0.key == cell.key }
        VStack(alignment: .leading, spacing: 2) {
          Text(head?.name ?? "").font(.footnote.bold()).foregroundStyle(LevelLook(head?.tone).text)
          FormBox(form: form, label: cell.placeholder, saved: cell.words, lines: 1...8) {
            form.write(.words, $0, row: row.id, level: cell.key)
          }
          .accessibilityLabel(cell.spoken)
        }
      }
      Button(Labels.removeCriterion, role: .destructive) { form.write(.removeRow, row: row.id) }
    }
  }

  private func isEmpty(_ blank: Rules.EditorShown) -> Bool {
    blank.name.trimmingCharacters(in: .whitespaces).isEmpty
  }

  private func leave() async {
    if await form.follow({ try await $0.formBlankCancelled() }) == "closed" { dismiss() }
  }

  private func save() async {
    await form.settled()
    guard let blank = form.shown.scoring.blank else { return }
    if isEmpty(blank) { return isNameless = true }
    await form.follow { try await $0.formBlankSaved() }
    if form.shown.scoring.blank == nil { dismiss() }
  }
}

/// What a criterion can be linked to, by its code or words.
private struct PickTag: View {
  let form: NewForm
  /// A row's id, or "new" for one made from what is picked.
  let row: String
  let taken: [Door.LinkedTagId]
  let pick: (Door.LinkedTagId) -> Void
  @Environment(\.dismiss) private var dismiss
  @State private var search = ""
  @State private var groups: [Rules.RubricTagGroup] = []

  var body: some View {
    List {
      ForEach(groups, id: \.name) { group in
        Section(group.name) {
          ForEach(group.tags) { tag in
            TickRow(isOn: taken.contains(tag.id)) {
              pick(tag.id)
              if row == "new" { dismiss() }
            } label: {
              Text(tag.name)
            }
          }
        }
      }
    }
    .searchable(text: $search, placement: .navigationBarDrawer(displayMode: .always), prompt: Labels.findExample)
    .navigationTitle(Labels.competencies)
    .navigationBarTitleDisplayMode(.inline)
    .task(id: "\(search) \(taken.count)") {
      await form.settled()
      let found = try? await form.rules.rubricTagGroups(false, row: row, search: search)
      if !Task.isCancelled, let found { groups = found }
    }
  }
}

extension NewForm {
  /// Something typed or tapped in the rubric being written.
  func write(_ does: Rules.RubricDoes, _ text: String = "", row: Door.RowId? = nil, level: Double = 0) {
    change { rules in
      let act = Rules.RubricAct(does: does, row: row?.rawValue ?? "", level: level, at: 0, text: text)
      return try await rules.formBlankDid(act)
    }
  }
}
