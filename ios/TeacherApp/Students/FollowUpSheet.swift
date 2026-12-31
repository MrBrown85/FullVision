import FullVisionKit
import SwiftUI
import TeacherKit

/// A follow-up being added or changed.
struct FollowUpEdit: Identifiable {
  let who: String
  let note: Rules.PhoneNote
  let kinds: [Rules.FollowUpNamed]
  let item: Rules.FollowUpShown?
  var id: String { note.card.key + (item?.id.rawValue ?? "new") }
}

/// Follow Up and Edit Follow-Up (shared/obs-follow-ups.ts): what happened, in one of four choices or in words.
struct FollowUpSheet: View {
  @Environment(Teacher.self) private var teacher
  @Environment(\.dismiss) private var dismiss
  let edit: FollowUpEdit
  let model: StudentsModel
  @State private var kind: Door.FollowUpKind?
  @State private var text = ""
  @State private var asking = false

  private var canSave: Bool { kind != nil || !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }

  var body: some View {
    NavigationStack {
      Form {
        Section {
          Text([edit.who, edit.note.card.typeName, edit.note.when].filter { !$0.isEmpty }.joined(separator: " · "))
            .font(.subheadline.bold())
          Text(edit.note.card.isCovered ? "Hidden on screen." : String(edit.note.card.text.prefix(140)))
            .foregroundStyle(Color.ink2)
        }
        Section("What Happened") {
          Flow(spacing: 8) {
            ForEach(edit.kinds) { choice in
              Button(choice.name) { kind = kind == choice.id ? nil : choice.id }
                .buttonStyle(.bordered)
                .tint(kind == choice.id ? Color.action : Color.ink2)
                .accessibilityAddTraits(kind == choice.id ? .isSelected : [])
            }
          }
          TextField("What happened?", text: $text, axis: .vertical).lineLimit(3...8)
        }
        if let item = edit.item {
          Section {
            Button("Delete Follow-Up", systemImage: "trash", role: .destructive) { asking = true }
              .confirmationDialog("Delete this follow-up?", isPresented: $asking, titleVisibility: .visible) {
                Button("Delete", role: .destructive) {
                  Task {
                    await model.deleteFollowUp(teacher, on: edit.note.card, id: item.id)
                    dismiss()
                  }
                }
              } message: {
                Text("It is taken off the observation for good.")
              }
          }
        }
      }
      .navigationTitle(edit.item == nil ? "Follow Up" : "Edit Follow-Up")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
        ToolbarItem(placement: .confirmationAction) {
          Button("Save") {
            Task {
              await model.saveFollowUp(teacher, on: edit.note.card, id: edit.item?.id, kind: kind, text: text)
              dismiss()
            }
          }
          .disabled(!canSave)
        }
      }
    }
    .onAppear {
      kind = edit.item?.kind
      text = edit.item?.text ?? ""
    }
  }
}

/// Open Concerns, each with the one-tap follow-ups (teacher-mobile/student-detail.ts, concernsSheetHtml).
struct ConcernsSheet: View {
  @Environment(Teacher.self) private var teacher
  @Environment(\.dismiss) private var dismiss
  let seen: Rules.PhoneNotes
  let model: StudentsModel

  var body: some View {
    NavigationStack {
      List(seen.notes.filter(\.card.isOpenConcern), id: \.card.key) { concern in
        VStack(alignment: .leading, spacing: 8) {
          HStack {
            Kind(kind: "concern", label: "Concern")
            Text(concern.when).font(.subheadline).foregroundStyle(Color.ink2)
            Spacer()
            Chip(text: "Open", alert: true)
          }
          NoteWords(card: concern.card)
          ShowWords(card: concern.card, toggle: model.toggleWords)
          Flow(spacing: 8) {
            ForEach(seen.kinds) { choice in
              Button(choice.name) {
                Task {
                  await model.saveFollowUp(teacher, on: concern.card, id: nil, kind: choice.id, text: "")
                  dismiss()
                }
              }
              .buttonStyle(.bordered)
              .tint(choice.id == .resolved ? Color(hex: 0x2E7D32) : Color.action)
            }
          }
        }
        .padding(.vertical, 6)
      }
      .navigationTitle("Open Concerns")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar { Button("Done", systemImage: "checkmark") { dismiss() } }
    }
  }
}
