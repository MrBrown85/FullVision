import FullVisionKit
import SwiftUI

/// What You've Noticed (shared/obs-card.ts, shared/obs-follow-ups.ts): the newest observation, then all of them.
struct ProfileObservations: View {
  @Environment(Teacher.self) private var teacher
  let profile: StudentProfile
  let model: StudentsModel
  @Binding var undo: String?
  @State private var deleting: StudentProfile.Observation?

  var body: some View {
    if let newest = profile.observations.first {
      Card {
        CardTitle("What You’ve Noticed")
        ObservationCard(observation: newest, who: profile.name, model: model, ask: ask)
        if profile.observations.count > 1 {
          DisclosureGroup("All \(profile.observations.count) Observations") {
            ForEach(profile.observations.dropFirst()) {
              ObservationCard(observation: $0, who: profile.name, model: model, ask: ask)
            }
          }
          .frame(minHeight: 44)
          .padding(.top, 8)
        }
      }
      .alert(
        deleting.map(title) ?? "", isPresented: Binding(get: { deleting != nil }, set: { if !$0 { deleting = nil } })
      ) {
        Button("Delete", role: .destructive) { if let deleting { remove(deleting) } }
        Button("Cancel", role: .cancel) {}
      } message: {
        if let deleting { Text(deleting.follow.items.isEmpty ? "" : many(deleting) + " deleted with it.") }
      }
    }
  }

  /// A delete asks first only when the observation has follow-ups.
  private func ask(_ observation: StudentProfile.Observation) {
    if observation.follow.items.isEmpty { remove(observation) } else { deleting = observation }
  }

  private func remove(_ observation: StudentProfile.Observation) {
    undo = observation.id
    model.deleteObservation(teacher, sid: observation.sid, id: observation.id)
  }

  private func many(_ observation: StudentProfile.Observation) -> String {
    observation.follow.items.count == 1 ? "Its follow-up is" : "Its follow-ups are"
  }

  private func title(_ observation: StudentProfile.Observation) -> String {
    let n = observation.follow.items.count
    return "Delete this observation and its \(n == 1 ? "follow-up" : "\(n) follow-ups")?"
  }
}

/// One observation with its follow-ups.
struct ObservationCard: View {
  let observation: StudentProfile.Observation
  let who: String
  let model: StudentsModel
  let ask: (StudentProfile.Observation) -> Void
  @State private var editing: FollowUpEdit?

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      HStack(spacing: 8) {
        Beside {
          Kind(kind: observation.kind, label: observation.kindLabel)
          Text(observation.withText.isEmpty ? observation.when : "\(observation.withText) · \(observation.when)")
            .font(.subheadline).foregroundStyle(Color.ink2)
        }
        Menu {
          Button("Delete Observation", systemImage: "trash", role: .destructive) { ask(observation) }
        } label: {
          Image(systemName: "ellipsis.circle").frame(minWidth: 44, minHeight: 44)
        }
        .accessibilityLabel("Observation Actions")
      }
      Text(observation.text).foregroundStyle(Color.ink)
      meta
      FollowUps(
        observation: observation, edit: { editing = FollowUpEdit(who: who, observation: observation, item: $0) })
    }
    .padding(.vertical, 8)
    .sheet(item: $editing) { FollowUpSheet(edit: $0, model: model) }
  }

  @ViewBuilder private var meta: some View {
    let words =
      [
        observation.private, observation.context, observation.assessment, observation.competency, observation.quoted,
      ]
      .filter { !$0.isEmpty } + observation.tags
    if !words.isEmpty {
      Flow(spacing: 6) { ForEach(words, id: \.self) { Text($0).font(.caption).foregroundStyle(Color.ink2) } }
    }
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
  let observation: StudentProfile.Observation
  let edit: (StudentProfile.Follow.Item?) -> Void
  @State private var open = false

  private var items: [StudentProfile.Follow.Item] { observation.follow.items }

  var body: some View {
    Beside {
      if let last = items.last {
        Button {
          open.toggle()
        } label: {
          Label(
            "\(items.count) \(items.count == 1 ? "follow-up" : "follow-ups") · last \(last.date)",
            systemImage: open ? "chevron.down" : "chevron.right"
          )
          .font(.subheadline)
        }
        .frame(minHeight: 44)
      }
      if observation.follow.resolved { Text("Resolved").font(.caption.bold()).foregroundStyle(LevelLook(3).text) }
      Spacer(minLength: 0)
      Button("+ Follow Up") { edit(nil) }
        .font(.subheadline).frame(minHeight: 44)
    }
    if open {
      ForEach(items) { item in
        Button {
          edit(item)
        } label: {
          VStack(alignment: .leading, spacing: 2) {
            Text([item.date, item.kindLabel].filter { !$0.isEmpty }.joined(separator: " · "))
              .font(.subheadline.weight(.semibold)).foregroundStyle(Color.ink)
            if !item.text.isEmpty { Text(item.text).font(.subheadline).foregroundStyle(Color.ink2) }
          }
          .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
          .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Edit Follow-Up from \(item.date)")
      }
    }
  }
}
