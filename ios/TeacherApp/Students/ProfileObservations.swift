import FullVisionKit
import SwiftUI
import TeacherKit

/// What You've Noticed (shared/obs-card.ts, shared/obs-follow-ups.ts): the newest observation, then all of them.
struct ProfileObservations: View {
  @Environment(Teacher.self) private var teacher
  let profile: Profile
  let model: StudentsModel
  @State private var deleting: (note: Rules.NoteCard, ask: Rules.DeleteAsked)?

  private var notes: [Rules.PhoneNote] { profile.seen.notes }

  var body: some View {
    if let newest = notes.first {
      Card {
        CardTitle("What You’ve Noticed")
        card(newest)
        if notes.count > 1 {
          DisclosureGroup("All \(notes.count) Observations") {
            ForEach(notes.dropFirst(), id: \.card.key) { card($0) }
          }
          .frame(minHeight: 44)
          .padding(.top, 8)
        }
      }
      .alert(
        deleting?.ask.title ?? "", isPresented: Binding(get: { deleting != nil }, set: { if !$0 { deleting = nil } })
      ) {
        Button("Delete", role: .destructive) {
          if let note = deleting?.note { Task { await model.undo.delete(note, teacher) } }
        }
        Button("Cancel", role: .cancel) {}
      } message: {
        Text(deleting?.ask.message ?? "")
      }
    }
  }

  private func card(_ note: Rules.PhoneNote) -> some View {
    ObservationCard(note: note, who: profile.student.name, kinds: profile.seen.kinds, model: model) {
      Task { await ask(note.card) }
    }
  }

  /// A delete asks first only when the observation has follow-ups.
  private func ask(_ note: Rules.NoteCard) async {
    let asked = try? await teacher.door.rules.deleteQuestion(Double(note.followUps.list.count))
    if let question = asked ?? nil { deleting = (note, question) } else { await model.undo.delete(note, teacher) }
  }
}

/// One observation with its follow-ups.
struct ObservationCard: View {
  let note: Rules.PhoneNote
  let who: String
  let kinds: [Rules.FollowUpNamed]
  let model: StudentsModel
  let delete: () -> Void
  @State private var editing: FollowUpEdit?

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      HStack(spacing: 8) {
        Beside {
          Kind(kind: note.card.type?.rawValue ?? "", label: note.card.typeName)
          Text(note.card.others.isEmpty ? note.when : "\(note.card.others) · \(note.when)")
            .font(.subheadline).foregroundStyle(Color.ink2)
        }
        Menu {
          Button("Delete Observation", systemImage: "trash", role: .destructive, action: delete)
        } label: {
          Image(systemName: "ellipsis.circle").frame(minWidth: 44, minHeight: 44)
        }
        .accessibilityLabel("Observation Actions")
      }
      NoteWords(card: note.card)
      ShowWords(card: note.card, toggle: model.toggleWords)
      if !note.about.isEmpty {
        Flow(spacing: 6) { ForEach(note.about, id: \.self) { Text($0).font(.caption).foregroundStyle(Color.ink2) } }
      }
      FollowUps(followUps: note.card.followUps, isCovered: note.card.isCovered) {
        editing = FollowUpEdit(who: who, note: note, kinds: kinds, item: $0)
      }
    }
    .padding(.vertical, 8)
    .sheet(item: $editing) { FollowUpSheet(edit: $0, model: model) }
  }
}

/// The type of an observation, in a block of its colour.
struct Kind: View {
  let kind: String, label: String

  var body: some View {
    if !label.isEmpty {
      Text(label).font(.caption.bold()).foregroundStyle(kind == "note" ? Color.ink : .white)
        .padding(.horizontal, 8).padding(.vertical, 3)
        .background(color, in: .rect(cornerRadius: 4))
    }
  }

  private var color: Color {
    switch kind {
    case "strength": Color(hex: 0x2E7D32)
    case "growth": Color.action
    case "concern": Color(hex: 0x92400E)
    default: Color(hex: 0xF2C200)
    }
  }
}

/// The strip at the foot of an observation: how many follow-ups, each opening to edit, and + Follow Up.
struct FollowUps: View {
  let followUps: Rules.FollowUpsShown
  /// The note's words wait for Show, so these do too, and none opens until then.
  let isCovered: Bool
  let edit: (Rules.FollowUpShown?) -> Void
  @State private var open = false

  var body: some View {
    Beside {
      if !followUps.list.isEmpty {
        Button {
          open.toggle()
        } label: {
          Label(
            followUps.summary,
            systemImage: open ? "chevron.down" : "chevron.right"
          )
          .font(.subheadline)
        }
        .frame(minHeight: 44)
      }
      if followUps.isResolved { Text("Resolved").font(.caption.bold()).foregroundStyle(LevelLook(3).text) }
      Spacer(minLength: 0)
      Button("+ Follow Up") { edit(nil) }
        .font(.subheadline).frame(minHeight: 44)
    }
    if open {
      ForEach(followUps.list) { item in
        Button {
          edit(item)
        } label: {
          VStack(alignment: .leading, spacing: 2) {
            Text([item.day, item.name].filter { !$0.isEmpty }.joined(separator: " · "))
              .font(.subheadline.weight(.semibold)).foregroundStyle(Color.ink)
            if isCovered {
              Text("Hidden on screen.").font(.subheadline).foregroundStyle(Color.ink2)
            } else if !item.text.isEmpty {
              Text(item.text).font(.subheadline).foregroundStyle(Color.ink2)
            }
          }
          .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
          .contentShape(.rect)
        }
        .buttonStyle(.plain).disabled(isCovered)
        .accessibilityLabel("Edit Follow-Up from \(item.day)")
      }
    }
  }
}
