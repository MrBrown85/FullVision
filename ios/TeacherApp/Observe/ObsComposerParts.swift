import FullVisionKit
import SwiftUI

/// A list the composer opens over the feed.
enum ObsPicking: String, Identifiable {
  case students, starters, tags, assessment, competency
  var id: String { rawValue }
}

/// The list, in a sheet of its own: ticked ones close with Done, a single choice or a starter closes itself.
struct ObsPickSheet: View {
  let picking: ObsPicking
  @Binding var draft: ObsDraft
  let roster: [ObsStudent]
  let options: ObsOptions
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    NavigationStack {
      Group {
        switch picking {
        case .students:
          PickList(
            title: "Students",
            groups: [ChoiceGroup(label: "", items: roster.map { Choice(id: $0.id, title: $0.name) })],
            chosen: $draft.students, multiple: true)
        case .starters: StartersView(draft: draft, pick: apply)
        case .tags:
          PickList(title: "Tags", groups: options.tags, chosen: $draft.tags, multiple: true, searchable: false)
        case .assessment:
          PickList(
            title: "Assessments", groups: [ChoiceGroup(label: "", items: options.assessments)], chosen: assessment)
        case .competency: PickList(title: "Competencies", groups: options.competencies, chosen: competency)
        }
      }
      .toolbar {
        if picking == .students || picking == .tags {
          ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() }.fontWeight(.semibold) }
        } else {
          ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
        }
      }
    }
    .presentationDetents([.medium, .large])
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
}

/// Who an observation is about, as a message's To: a chip each, and + Student.
struct ObsWho: View {
  let students: [ObsStudent]
  /// A saved observation stays with its student.
  let fixed: Bool
  let remove: (String) -> Void
  let add: () -> Void

  var body: some View {
    ScrollView(.horizontal) {
      HStack(spacing: 6) {
        ForEach(students) { student in
          HStack(spacing: 0) {
            Text(student.name).font(.footnote.weight(.semibold)).foregroundStyle(Color.ink).lineLimit(1)
              .padding(.leading, 10).padding(.trailing, fixed ? 10 : 2)
            if !fixed {
              Button {
                remove(student.id)
              } label: {
                Image(systemName: "xmark").font(.caption2.weight(.bold)).foregroundStyle(Color.ink2)
                  .frame(width: 28, height: 32).contentShape(.rect)
              }
              .accessibilityLabel("Remove \(student.name)")
            }
          }
          .frame(minHeight: 32).background(Color.black.opacity(0.05), in: .capsule)
        }
        if !fixed {
          Button(action: add) {
            Label(students.isEmpty ? "Choose Students" : "Student", systemImage: "plus")
              .font(.footnote.weight(.semibold)).foregroundStyle(Color.action)
              .padding(.horizontal, 10).frame(minHeight: 32).background(Color.action.opacity(0.1), in: .capsule)
          }
          .accessibilityLabel("Choose Students")
        }
      }
    }
    .scrollIndicators(.hidden)
  }
}

/// What is set besides the words, each as a chip with ✕: the context, the tags, the assessment and competency, and
/// Also Save as Starter.
struct ObsSet: View {
  @Binding var draft: ObsDraft
  let options: ObsOptions
  let kinds: [Choice]
  let fromReflection: Bool

  var body: some View {
    // The dots have no words: the chosen kind says its own here, as the feed's block does.
    let kind = kinds.first { $0.id == draft.sentiment }
    let context = options.contexts.first { $0.id == draft.context }?.title
    let competency = options.competencies.lazy.flatMap(\.items).first { $0.id == draft.competency }?.title
    if kind != nil || fromReflection || context != nil || !draft.tags.isEmpty || draft.assessment != nil
      || competency != nil
      || draft.saveStarter
    {
      ScrollView(.horizontal) {
        HStack(spacing: 6) {
          if let kind { TypeBlock(kind: kind.id, word: kind.title) }
          if fromReflection {
            chip("arrow.uturn.left", "From a Reflection", nil)
          } else if let context {
            chip("mappin", context) { draft.context = nil }
          }
          ForEach(draft.tags, id: \.self) { key in
            chip(nil, options.tagLabel(key)) { draft.tags.removeAll { $0 == key } }
          }
          if let assessment = draft.assessment { chip("doc.text", assessment.title) { draft.assessment = nil } }
          if let competency { chip("star", competency) { draft.competency = nil } }
          if draft.saveStarter { chip("text.badge.plus", "Also Save as Starter") { draft.saveStarter = false } }
        }
      }
      .scrollIndicators(.hidden)
    }
  }

  private func chip(_ icon: String?, _ words: String, _ remove: (() -> Void)?) -> some View {
    HStack(spacing: 4) {
      if let icon { Image(systemName: icon).font(.caption) }
      Text(words).font(.footnote).lineLimit(1)
      if let remove {
        Button(action: remove) {
          Image(systemName: "xmark").font(.caption2.weight(.bold)).foregroundStyle(Color.ink2)
            .frame(width: 24, height: 30).contentShape(.rect)
        }
        .accessibilityLabel("Remove \(words)")
      }
    }
    .foregroundStyle(Color.ink).padding(.leading, 10).padding(.trailing, remove == nil ? 10 : 0).frame(minHeight: 30)
    .background(Color.said, in: .capsule)
  }
}

/// Strength, Growth, Concern and Note as four dots in their colours; the chosen one is larger with a tick, and a tap
/// on it again takes it off.
struct ObsKindDots: View {
  @Binding var kind: String?
  let kinds: [Choice]

  var body: some View {
    HStack(spacing: 2) {
      ForEach(kinds) { choice in
        let on = kind == choice.id
        Button {
          kind = on ? nil : choice.id
        } label: {
          ZStack {
            Circle().fill(TypeBlock.fills[choice.id] ?? Color.ink2).frame(width: on ? 26 : 18, height: on ? 26 : 18)
            if on {
              Image(systemName: "checkmark").font(.caption2.weight(.heavy))
                .foregroundStyle(choice.id == "note" ? Color.ink : .white)
            }
          }
          .frame(width: 34, height: 38).contentShape(.rect)
        }
        .accessibilityLabel(choice.title)
        .accessibilityIdentifier("kind-\(choice.id)")
        .accessibilityAddTraits(on ? .isSelected : [])
        .animation(.snappy(duration: 0.2), value: on)
      }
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
