import FullVisionKit
import SwiftUI

/// Groups students made, asking for the teacher's OK (teacher-mobile/team-phone.ts).
struct GroupsAskingView: View {
  let assessment: String
  let title: String
  @Environment(Teacher.self) private var teacher
  @Environment(\.dismiss) private var dismiss
  @State private var groups: [AskingGroup]?

  var body: some View {
    NavigationStack {
      List {
        Section(title) { ForEach(groups ?? []) { row($0) } }
      }
      .navigationTitle(count)
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) { Button("Close", systemImage: "xmark") { dismiss() } }
        ToolbarItem(placement: .confirmationAction) {
          let all = groups?.count ?? 0
          Button(all == 1 ? "OK" : "OK All \(all)") { answer { await teacher.grade("okAllGroups", assessment) } }
            .disabled(all == 0)
        }
      }
    }
    .presentationDetents([.medium, .large])
    .task { groups = await teacher.grade("asking", assessment) }
  }

  private var count: String {
    let all = groups?.count ?? 0
    return "\(all) \(all == 1 ? "Group" : "Groups") Asking"
  }

  private func row(_ group: AskingGroup) -> some View {
    VStack(alignment: .leading, spacing: 10) {
      VStack(alignment: .leading, spacing: 2) {
        Text(group.names).font(.headline)
        Text(group.note).font(.subheadline).foregroundStyle(Color.ink2)
      }
      Columns {
        button("Say No", "xmark") { reply(group, false) }
        NavigationLink {
          ChangeGroupView(assessment: assessment, group: group) { groups = $0 }
        } label: {
          label("Change", "pencil")
        }
        .buttonStyle(.bordered)
        button("OK", "checkmark") { reply(group, true) }
      }
      .buttonBorderShape(.roundedRectangle(radius: 10))
    }
    .padding(.vertical, 4)
  }

  private func button(_ title: String, _ icon: String, action: @escaping () -> Void) -> some View {
    Button(action: action) { label(title, icon) }.buttonStyle(.bordered).accessibilityLabel(title)
  }
  private func label(_ title: String, _ icon: String) -> some View {
    Label(title, systemImage: icon).fontWeight(.semibold).frame(maxWidth: .infinity, minHeight: 30)
  }

  private func reply(_ group: AskingGroup, _ ok: Bool) {
    answer { await teacher.grade("answerGroup", assessment, group.id, ok, group.askedAt) }
  }

  private func answer(_ send: @escaping () async -> [AskingGroup]?) {
    Task {
      groups = await send() ?? groups
      teacher.changed()
      if groups?.isEmpty == true { dismiss() }
    }
  }
}

/// Change Group: who moves, then where to.
private struct ChangeGroupView: View {
  let assessment: String
  let group: AskingGroup
  let done: ([AskingGroup]) -> Void
  @Environment(Teacher.self) private var teacher
  @Environment(\.dismiss) private var dismiss
  @State private var members: [GroupMove] = []

  var body: some View {
    List {
      Section("Who Moves?") {
        ForEach(members) { member in
          Menu(member.name) {
            ForEach(member.to, id: \.value) { place in
              Button(place.title) {
                Task {
                  let moved: [AskingGroup]? = await teacher.grade("moveToGroup", assessment, member.id, place.value)
                  teacher.changed()
                  guard let moved else { return }
                  done(moved)
                  dismiss()
                }
              }
            }
          }
          .accessibilityHint("Move \(member.first) To")
        }
      }
    }
    .navigationTitle("Change Group")
    .task { members = await teacher.grade("groupMoves", assessment, group.id) ?? [] }
  }
}
