import FullVisionKit
import SwiftUI

/// A follow-up being added or changed.
struct FollowUpEdit: Identifiable {
  let who: String
  let observation: StudentProfile.Observation
  let item: StudentProfile.Follow.Item?
  var id: String { observation.id + (item?.id ?? "new") }
}

/// Follow Up and Edit Follow-Up (shared/obs-follow-ups.ts): what happened, in one of four choices or in words.
struct FollowUpSheet: View {
  @Environment(Teacher.self) private var teacher
  @Environment(\.dismiss) private var dismiss
  let edit: FollowUpEdit
  let model: StudentsModel
  @State private var kind: String?
  @State private var text = ""
  @State private var asking = false

  private var canSave: Bool { kind != nil || !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }

  var body: some View {
    NavigationStack {
      Form {
        Section {
          Text("\(edit.who) · \(edit.observation.kindLabel) · \(edit.observation.when)").font(.subheadline.bold())
          Text(String(edit.observation.text.prefix(140))).foregroundStyle(Color.ink2)
        }
        Section("What Happened") {
          Flow(spacing: 8) {
            ForEach(edit.observation.follow.kinds) { choice in
              Button(choice.label) { kind = kind == choice.key ? nil : choice.key }
                .buttonStyle(.bordered)
                .tint(kind == choice.key ? Color.action : Color.ink2)
                .accessibilityAddTraits(kind == choice.key ? .isSelected : [])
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
                    await model.deleteFollowUp(teacher, obID: edit.observation.id, followUp: item.id)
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
              await model.saveFollowUp(
                teacher, obID: edit.observation.id, followUp: edit.item?.id, kind: kind, text: text)
              dismiss()
            }
          }
          .disabled(!canSave)
        }
      }
    }
    .onAppear {
      kind = edit.item.flatMap { $0.kind.isEmpty ? nil : $0.kind }
      text = edit.item?.text ?? ""
    }
  }
}

/// Open Concerns, each with the one-tap follow-ups (teacher-mobile/student-detail.ts, concernsSheetHtml).
struct ConcernsSheet: View {
  @Environment(Teacher.self) private var teacher
  @Environment(\.dismiss) private var dismiss
  let profile: StudentProfile
  let model: StudentsModel

  var body: some View {
    NavigationStack {
      List(profile.observations.filter(\.open)) { concern in
        VStack(alignment: .leading, spacing: 8) {
          HStack {
            Kind(kind: "concern", label: "Concern")
            Text(concern.when).font(.subheadline).foregroundStyle(Color.ink2)
            Spacer()
            Chip(text: "Open", alert: true)
          }
          Text(concern.text)
          Flow(spacing: 8) {
            ForEach(concern.follow.kinds) { choice in
              Button(choice.label) {
                Task {
                  await model.saveFollowUp(teacher, obID: concern.id, followUp: nil, kind: choice.key, text: "")
                  dismiss()
                }
              }
              .buttonStyle(.bordered)
              .tint(choice.key == "resolved" ? Color(hex: 0x2E7D32) : Color.action)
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
