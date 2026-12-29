import FullVisionKit
import SwiftUI
import TeacherKit

private typealias Labels = Rules.NewAssessmentLabels

/// What it is, where it goes and when.
struct FormDetails: View {
  let form: NewForm
  @State private var isPast = false
  @State private var isAdding = false
  @State private var kind = ""

  private var shown: Rules.FormShown { form.shown }
  /// No type is kept as a sign alone.
  private static let add = "+"

  var body: some View {
    if !shown.isEdit {
      Section {
        NavigationLink {
          PastWork(form: form)
        } label: {
          Label(Labels.startPast, systemImage: "clock.arrow.circlepath")
        }
      }
    }
    Section {
      FormBox(form: form, label: Labels.title, saved: shown.title) { form.did(.title, $0) }.font(.headline)
      FormBox(form: form, label: Labels.description, saved: shown.description, lines: 2...8) {
        form.did(.description, $0)
      }
    } footer: {
      FormNote(problem: form.problem(at: "title"), hint: shown.studentsSee ? Labels.studentsRead : "")
    }
    Section {
      if !shown.hasNoCategories { pick(Labels.category, shown.categories, shown.category, .category) }
      kinds
      if shown.modules.count > 1 { pick(Labels.module, shown.modules, shown.module, .module) }
    } footer: {
      FormNote(problem: form.problem(at: "category"), hint: shown.hasNoCategories ? Labels.noCategories : "")
    }
    Section {
      FormDay(label: Labels.assigned, day: shown.assigned) { form.did(.assigned, $0) }
      FormDay(label: "Due Date", day: shown.due, canClear: true, starts: shown.assigned) { form.did(.due, $0) }
    } footer: {
      FormNote(problem: shown.isDueEarly ? Labels.dueEarly : "", hint: shown.seen)
    }
  }

  private func pick(_ name: String, _ choices: [Rules.FormChoice], _ now: String, _ does: Rules.FormDoes) -> some View {
    Picker(name, selection: form.chosen(now, does)) { ForEach(choices) { Text($0.name).tag($0.id) } }
  }

  private var kinds: some View {
    Picker(
      Labels.kind,
      selection: Binding {
        shown.kinds.chosen
      } set: {
        if $0 == Self.add { isAdding = true } else { form.did(.kind, $0) }
      }
    ) {
      ForEach(shown.kinds.usual) { Text($0.name).tag($0.id) }
      if !shown.kinds.own.isEmpty {
        Section(Labels.thisClass) { ForEach(shown.kinds.own) { Text($0.name).tag($0.id) } }
      }
      Section { Text(Labels.addKind).tag(Self.add) }
    }
    .alert(Labels.newKind, isPresented: $isAdding) {
      TextField(Labels.kindExample, text: $kind)
      Button("Cancel", role: .cancel) { kind = "" }
      Button(Labels.add) {
        if !kind.trimmingCharacters(in: .whitespaces).isEmpty { form.did(.addKind, kind) }
        kind = ""
      }
    }
  }
}

/// Start From a Past Assessment: a search over the teacher's work in every class. Each class's shows as it loads.
private struct PastWork: View {
  let form: NewForm
  @Environment(\.dismiss) private var dismiss
  @State private var search = ""
  @State private var shown: Rules.FormPast?
  /// Goes up as another class loads.
  @State private var loaded = 0

  var body: some View {
    List {
      ForEach(shown?.groups ?? [], id: \.name) { group in
        Section(group.name) {
          ForEach(group.rows) { row in
            Button {
              form.change { try await $0.formStartedFrom(row.classId, id: row.id) }
              dismiss()
            } label: {
              VStack(alignment: .leading, spacing: 2) {
                Text(row.title).foregroundStyle(Color.ink)
                Text(row.about).font(.footnote).foregroundStyle(Color.ink2)
              }
              .frame(maxWidth: .infinity, alignment: .leading).contentShape(.rect)
            }
          }
        }
      }
    }
    .overlay { if let shown, shown.groups.isEmpty { ContentUnavailableView(shown.none, systemImage: "tray") } }
    .searchable(text: $search, placement: .navigationBarDrawer(displayMode: .always), prompt: Labels.findPast)
    .navigationTitle(Labels.pastWork)
    .navigationBarTitleDisplayMode(.inline)
    .task {
      for other in (try? await form.door.readOtherClasses(form.shown.classId)) ?? [] {
        try? await form.door.lookInClass(other.id)
        loaded += 1
      }
    }
    .task(id: "\(loaded) \(search)") {
      let now = try? await form.rules.readFormPast(search)
      if !Task.isCancelled, let now { shown = now }
    }
  }
}

/// The teacher's other classes, to add it to, with its dates in each.
struct FormClasses: View {
  let classes: Rules.ClassesShown
  let form: NewForm

  var body: some View {
    Section {
      TickRow(isOn: true, tap: {}, label: { Text(classes.here) }).disabled(true)
      ForEach(classes.others) { other in
        TickRow(isOn: other.isOn && !other.hasIt) {
          form.did(.toClass, other.id.rawValue)
        } label: {
          VStack(alignment: .leading) {
            Text(other.name)
            if other.hasIt { Text(Labels.alreadyThere).font(.footnote).foregroundStyle(Color.ink2) }
          }
        }
        .disabled(other.hasIt)
      }
      if classes.hasDates {
        Picker(
          Labels.dates,
          selection: Binding {
            classes.isPerClass
          } set: {
            form.did(.perClass, $0)
          }
        ) {
          Text(Labels.sameDates).tag(false)
          Text(Labels.perClass).tag(true)
        }
      }
    } header: {
      Text(Labels.classes)
    } footer: {
      FormNote(hint: classes.already)
    }
    ForEach(classes.dates) { each in
      Section(each.name) {
        FormDay(label: Labels.assigned, day: each.assigned) { form.did(.assignedThere, "\(each.id.rawValue)|\($0)") }
        FormDay(label: "Due Date", day: each.due, canClear: true, starts: each.assigned) {
          form.did(.dueThere, "\(each.id.rawValue)|\($0)")
        }
      }
    }
  }
}
