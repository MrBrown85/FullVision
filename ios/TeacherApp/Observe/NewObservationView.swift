import FullVisionKit
import SwiftUI

/// New Observation (teacher-mobile/tab-observe.ts, presentNewObsSheet), presented as a sheet. `student` or `students`: who it
/// is about, when a screen already knows. Words not added wait for the next one.
struct NewObservationView: View {
  var student: String?
  var students: [String] = []
  @Environment(Teacher.self) private var teacher
  @Environment(\.dismiss) private var dismiss
  @State private var draft = ObsDraft()
  @State private var options = ObsOptions()
  @State private var roster: [ObsStudent] = []
  @State private var toFlag: [ObsStudent]?
  @State private var added = false
  @State private var who = ""
  @State private var failure: String?

  var body: some View {
    NavigationStack {
      if let toFlag {
        FlagOffer(students: toFlag) { dismiss() }
      } else {
        form
      }
    }
    .task { await load() }
    .task(id: draft.students) {
      if let cid = teacher.classID { who = await teacher.engine.who(draft.students, in: cid) ?? "" }
    }
    .sensoryFeedback(.success, trigger: added)
    .onDisappear { if !added { keep(draft.text) } }
  }

  private var form: some View {
    Form {
      if let failure { Section { Message(text: failure) } }
      Section {
        NavigationLink {
          PickList(title: "Students", groups: [studentGroup], chosen: $draft.students, multiple: true)
        } label: {
          PickedRow(name: "Student", value: who)
        }
        TextField("What did you notice?", text: $draft.text, axis: .vertical).lineLimit(3...)
          .accessibilityLabel("Observation")
        SpeakButton { draft.text = joined(draft.text, $0) }
        NavigationLink("Starters") { StartersView(draft: draft, pick: apply) }
      } header: {
        TypeChoices(kind: $draft.sentiment)
      }
      Section { ContextMenu(context: $draft.context, choices: options.contexts) }
      TagRows(tags: $draft.tags, options: options)
      Section {
        Toggle("Also Save as Starter", isOn: $draft.saveStarter)
        NavigationLink {
          PickList(
            title: "Assessments", groups: [ChoiceGroup(label: "", items: options.assessments)], chosen: assessment)
        } label: {
          PickedRow(name: "Assessment", value: draft.assessment?.title ?? "")
        }
        NavigationLink {
          PickList(title: "Competencies", groups: options.competencies, chosen: competency)
        } label: {
          PickedRow(name: "Competency", value: competencyName)
        }
      }
    }
    .navigationTitle(title).navigationBarTitleDisplayMode(.inline)
    .toolbar {
      ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
      ToolbarItem(placement: .confirmationAction) {
        Button("Add") { Task { await add() } }.disabled(!ready)
      }
    }
  }

  private var studentGroup: ChoiceGroup {
    ChoiceGroup(label: "", items: roster.map { Choice(id: $0.id, title: $0.name) })
  }

  private var chosen: [ObsStudent] { roster.filter { draft.students.contains($0.id) } }

  private var title: String { chosen.count == 1 ? chosen[0].name : "New Observation" }

  private var ready: Bool {
    !draft.students.isEmpty && !draft.text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
  }

  private var competencyName: String {
    options.competencies.lazy.flatMap(\.items).first { $0.id == draft.competency }?.title ?? ""
  }

  private var assessment: Binding<[String]> {
    Binding(
      get: { draft.assessment.map { [$0.id] } ?? [] },
      set: { ids in
        let found = options.assessments.first { $0.id == ids.first }
        draft.assessment = found.map { ObsDraft.Linked(id: $0.id, title: $0.title) }
      })
  }

  private var competency: Binding<[String]> {
    Binding(get: { draft.competency.map { [$0] } ?? [] }, set: { draft.competency = $0.first })
  }

  /// A starter puts its words in the box, sets the kind and context where none is chosen, and adds its tags.
  private func apply(_ starter: Starter) {
    draft.text = joined(draft.text, starter.text)
    draft.sentiment = draft.sentiment ?? starter.sentiment
    draft.context = draft.context ?? starter.context
    draft.tags += starter.dims.filter { !draft.tags.contains($0) }
    draft.starter = starter.key.hasPrefix("suggested-") ? nil : starter.key
  }

  private func load() async {
    guard let cid = teacher.classID else { return }
    if draft.students.isEmpty { draft.students = students + (student.map { [$0] } ?? []) }
    if draft.text.isEmpty { draft.text = await teacher.engine.read(String.self, "globalThis.obsUnsent || ''") ?? "" }
    options = await teacher.engine.options(cid) ?? options
    roster = await teacher.engine.students(cid) ?? roster
  }

  /// Unsent words are kept in the engine, so signing out drops them with everything else.
  private func keep(_ text: String) {
    let engine = teacher.engine
    Task { _ = try? await engine?.call("globalThis.obsUnsent = \(quote(text))") }
  }

  private func add() async {
    guard let cid = teacher.classID else { return }
    let read = await teacher.engine.shorthand(draft, in: cid)
    guard !read.text.isEmpty, !read.students.isEmpty else { return }
    failure = nil
    let saved = await teacher.saveObservation(read)
    guard saved.complete else {
      // Some students may have theirs: asking again saves only the others, and the words stay. The phone page says
      // something only when the phone is full.
      draft = read
      draft.students.removeAll { id in saved.saved.contains { $0.sid == id } }
      if let starter = saved.starter { (draft.starter, draft.saveStarter) = (starter, false) }
      failure = saved.thrown ? nil : saved.problem
      return
    }
    added = true
    keep("")
    let unflagged = roster.filter { read.students.contains($0.id) && !$0.flagged }
    if read.sentiment == "concern", !unflagged.isEmpty { toFlag = unflagged } else { dismiss() }
  }
}

/// Context, one of five, or None.
struct ContextMenu: View {
  @Binding var context: String?
  let choices: [Choice]

  var body: some View {
    Picker("Context", selection: $context) {
      ForEach(choices) { Text($0.title).tag(String?.some($0.id)) }
      Text("None").tag(String?.none)
    }
  }
}

/// Concern Added: the students not flagged yet, each to flag so the concern stays in view.
struct FlagOffer: View {
  @State var students: [ObsStudent]
  let done: () -> Void
  @Environment(Teacher.self) private var teacher

  var body: some View {
    Screen {
      Text("Flag the student so the concern stays in view?").foregroundStyle(Color.ink)
      ForEach(students) { student in
        BigButton("Flag \(student.first)", systemImage: "flag", prominent: true) {
          Task {
            await teacher.flagStudent(student.id)
            students.removeAll { $0.id == student.id }
            if students.isEmpty { done() }
          }
        }
      }
      BigButton("Not Now", systemImage: "clock", action: done).tint(Color.ink)
    }
    .navigationTitle("Concern Added").navigationBarTitleDisplayMode(.inline)
    .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done", action: done) } }
  }
}
