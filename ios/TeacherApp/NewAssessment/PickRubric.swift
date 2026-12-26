import FullVisionKit
import SwiftUI
import TeacherKit

private typealias Labels = Rules.NewAssessmentLabels

/// Choose a Rubric: one of the class's, or a copy of another class's. A tap opens it to read, with the button to use it.
struct PickRubric: View {
  let form: NewForm
  var isFromAnother = false
  @Environment(\.dismiss) private var dismiss
  @State private var search = ""
  @State private var shown: Rules.FormRubricPick?
  @State private var reading: Door.RubricId?
  @State private var classes: [Door.OtherClass] = []
  @State private var from: Door.ClassId?
  /// The other classes that have loaded.
  @State private var here: Set<Door.ClassId> = []

  var body: some View {
    List {
      if isFromAnother {
        Picker(Labels.from, selection: $from) { ForEach(classes) { Text($0.name).tag(Optional($0.id)) } }
      } else if form.shown.scoring.rubric != nil {
        Button(Labels.useNone) { use(nil) }
      }
      ForEach(shown?.groups ?? [], id: \.name) { group in
        Section(group.name) { ForEach(group.rows, content: line) }
      }
    }
    .overlay { if let shown, shown.groups.isEmpty { ContentUnavailableView(shown.none, systemImage: "tray") } }
    .modifier(Searches(text: $search, isOn: !isFromAnother))
    .navigationTitle(isFromAnother ? Labels.copyFrom : Labels.chooseRubric)
    .navigationBarTitleDisplayMode(.inline)
    .task {
      guard isFromAnother, classes.isEmpty else { return }
      classes = (try? await form.door.readOtherClasses(form.shown.classId)) ?? []
      from = classes.first?.id
    }
    .task(id: from) {
      guard let from else { return }
      try? await form.door.lookInClass(from)
      here.insert(from)
    }
    .task(id: "\(search) \(from?.rawValue ?? "") \(here.count)") {
      if let now = await read(nil), !Task.isCancelled { shown = now }
    }
    .navigationDestination(item: $reading) { id in
      ReadRubric(form: form, read: { await read(id) }, use: { use(id) }, isCopy: isFromAnother)
    }
  }

  private func line(_ row: Rules.PickRow) -> some View {
    Button {
      reading = row.id
    } label: {
      VStack(alignment: .leading, spacing: 2) {
        Text(row.name).foregroundStyle(Color.ink)
        ForEach([row.codes, row.last].filter { !$0.isEmpty }, id: \.self) {
          Text($0).font(.footnote).foregroundStyle(Color.ink2)
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading).contentShape(.rect)
    }
  }

  private func read(_ picked: Door.RubricId?) async -> Rules.FormRubricPick? {
    if !isFromAnother { return try? await form.rules.readFormRubrics(search, picked: picked) }
    guard let from else { return nil }
    return try? await form.rules.readRubricsFrom(from, picked: picked, isHere: here.contains(from))
  }

  private func use(_ id: Door.RubricId?) {
    Task {
      let isOn = if isFromAnother, let id, let from { await form.copy(id, from: from) } else { await form.use(id) }
      guard isOn else { return }
      reading = nil
      dismiss()
    }
  }
}

private struct Searches: ViewModifier {
  @Binding var text: String
  let isOn: Bool

  func body(content: Content) -> some View {
    if isOn {
      content.searchable(
        text: $text, placement: .navigationBarDrawer(displayMode: .always), prompt: Labels.findRubric)
    } else {
      content
    }
  }
}

/// One rubric to read before it is used.
private struct ReadRubric: View {
  let form: NewForm
  let read: () async -> Rules.FormRubricPick?
  let use: () -> Void
  let isCopy: Bool
  @State private var shown: Rules.FormRubricPick?

  var body: some View {
    List {
      if let look = shown?.look {
        Section {
          RubricLines(form: form, look: look)
        } header: {
          Text(shown?.meta ?? "").textCase(nil)
        }
      }
    }
    .navigationTitle(shown?.look?.name ?? "")
    .navigationBarTitleDisplayMode(.inline)
    .safeAreaInset(edge: .bottom) {
      BigButton(isCopy ? Labels.copyAndUse : Labels.useRubric, systemImage: "checkmark", prominent: true, action: use)
        .padding(.horizontal, 16).padding(.vertical, 10).background(.bar)
        .disabled(shown?.look == nil)
    }
    .task { shown = await read() }
  }
}
