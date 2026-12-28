import FullVisionKit
import SwiftUI
import TeacherKit

/// A list the composer opens over the feed.
enum ObsPicking: String, Identifiable {
  case students, starters, tags, assessment, competency
  var id: String { rawValue }
}

/// The list, in a sheet of its own: ticked ones close with Done, a single choice or a starter closes itself.
struct ObsPickSheet: View {
  let picking: ObsPicking
  @Binding var draft: Rules.Draft
  let roster: [Door.Student]
  let box: Rules.PhoneBox?
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    NavigationStack {
      Group {
        switch picking {
        case .students:
          PickList(
            title: "Students",
            groups: [ChoiceGroup(label: "", items: roster.map { Choice(id: $0.id.rawValue, title: $0.name) })],
            chosen: raw($draft.studentIds), multiple: true)
        case .starters: StartersView(draft: $draft)
        case .tags:
          PickList(title: "Tags", groups: tags, chosen: raw($draft.note.tagIds), multiple: true, searchable: false)
        case .assessment:
          PickList(
            title: "Assessments", groups: [ChoiceGroup(label: "", items: work)], chosen: one($draft.note.assessmentId))
        case .competency: PickList(title: "Competencies", groups: competencies, chosen: one($draft.note.mapLineId))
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

  private var tags: [ChoiceGroup] {
    (box?.tags ?? []).map { group in
      ChoiceGroup(label: group.name, items: group.tags.map { Choice(id: $0.id.rawValue, title: $0.name) })
    }
  }

  private var work: [Choice] {
    (box?.work ?? []).map { Choice(id: $0.id.rawValue, title: $0.name, detail: $0.day) }
  }

  private var competencies: [ChoiceGroup] {
    (box?.map ?? []).map { section in
      ChoiceGroup(label: section.name, items: section.lines.map { Choice(id: $0.id.rawValue, title: $0.name) })
    }
  }

  /// The list's own names for what is picked.
  private func raw<Id: DoorId>(_ ids: Binding<[Id]>) -> Binding<[String]> {
    Binding<[String]>(
      get: { ids.wrappedValue.map { $0.rawValue } },
      set: { (names: [String]) in ids.wrappedValue = names.compactMap { Id(rawValue: $0) } })
  }

  private func one<Id: DoorId>(_ id: Binding<Id?>) -> Binding<[String]> {
    Binding<[String]>(
      get: { [id.wrappedValue?.rawValue].compactMap { $0 } },
      set: { (names: [String]) in id.wrappedValue = names.first.flatMap { Id(rawValue: $0) } })
  }
}

/// Who an observation is about, as a message's To: a chip each, and + Student.
struct ObsWho: View {
  let students: [Door.Student]
  /// A saved observation stays with its student.
  let fixed: Bool
  let remove: (Door.StudentId) -> Void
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
  @Binding var draft: Rules.Draft
  @Binding var keepsStarter: Bool
  let box: Rules.PhoneBox?
  let fromReflection: Bool

  var body: some View {
    // The dots have no words: the chosen kind says its own here, as the feed's block does.
    let note = draft.note
    let kind = box?.types.first { $0.id == note.type }
    let context = box?.contexts.first { $0.id == note.context }?.name
    let tags = (box?.tags ?? []).flatMap(\.tags).filter { note.tagIds.contains($0.id) }
    let work = box?.work.first { $0.id == note.assessmentId }?.name
    let competency = (box?.map ?? []).lazy.flatMap(\.lines).first { $0.id == note.mapLineId }?.name
    if kind != nil || fromReflection || keepsStarter || !tags.isEmpty || context != nil || work != nil
      || competency != nil
    {
      ScrollView(.horizontal) {
        HStack(spacing: 6) {
          if let kind { TypeBlock(kind: kind.id.rawValue, word: kind.name) }
          if fromReflection {
            chip("arrow.uturn.left", "From a Reflection", nil)
          } else if let context {
            chip("mappin", context) { draft.note.context = nil }
          }
          ForEach(tags) { tag in chip(nil, tag.name) { draft.note.tagIds.removeAll { $0 == tag.id } } }
          if let work { chip("doc.text", work) { draft.note.assessmentId = nil } }
          if let competency { chip("star", competency) { draft.note.mapLineId = nil } }
          if keepsStarter { chip("text.badge.plus", "Also Save as Starter") { keepsStarter = false } }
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
  @Binding var kind: Door.ObservationType?
  let kinds: [Rules.TypeNamed]

  var body: some View {
    HStack(spacing: 2) {
      ForEach(kinds) { choice in
        let on = kind == choice.id
        Button {
          kind = on ? nil : choice.id
        } label: {
          ZStack {
            Circle().fill(TypeBlock.fills[choice.id.rawValue] ?? Color.ink2).frame(
              width: on ? 26 : 18, height: on ? 26 : 18)
            if on {
              Image(systemName: "checkmark").font(.caption2.weight(.heavy))
                .foregroundStyle(choice.id == .note ? Color.ink : .white)
            }
          }
          .frame(width: 34, height: 38).contentShape(.rect)
        }
        .accessibilityLabel(choice.name)
        .accessibilityIdentifier("kind-\(choice.id.rawValue)")
        .accessibilityAddTraits(on ? .isSelected : [])
        .animation(.snappy(duration: 0.2), value: on)
      }
    }
  }
}

/// Concern Added: the students not flagged yet, each to flag so the concern stays in view.
struct FlagOffer: View {
  @State var students: [Door.Student]
  let done: () -> Void
  @Environment(Teacher.self) private var teacher

  var body: some View {
    Screen {
      Text("Flag the student so the concern stays in view?").foregroundStyle(Color.ink)
      ForEach(students) { student in
        BigButton("Flag \(student.shortName)", systemImage: "flag", prominent: true) {
          Task {
            if let openClass = teacher.openClass {
              try? await teacher.door.setFlagged(openClass, studentId: student.id, flagged: true)
            }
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
