import FullVisionKit
import SwiftUI

/// Groups students made, asking for the teacher's OK (teacher-mobile/team-phone.ts). Laid out as Apple's Ask to Buy:
/// per group a quiet Say No and a solid OK, the names opening Change Group, and a swipe either way (design audit,
/// Dec 19).
struct GroupsAskingView: View {
  let assessment: String
  let title: String
  @Environment(Teacher.self) private var teacher
  @Environment(\.dismiss) private var dismiss
  @State private var groups: [AskingGroup]?
  @State private var changing: AskingGroup?

  var body: some View {
    NavigationStack {
      List {
        Section {
          ForEach(groups ?? []) { row($0) }
        } header: {
          VStack(alignment: .leading, spacing: 4) {
            Text(title).font(.headline).foregroundStyle(Color.ink)
            Text("Students made these groups. OK them, or tap one to change who's in it.")
              .font(.subheadline).foregroundStyle(Color.ink2)
          }
          .textCase(nil).padding(.bottom, 6)
        }
      }
      .navigationTitle(count)
      .navigationBarTitleDisplayMode(.inline)
      .navigationDestination(item: $changing) { group in
        ChangeGroupView(assessment: assessment, group: group) { groups = $0 }
      }
      .toolbar {
        ToolbarItem(placement: .cancellationAction) { Button("Close", systemImage: "xmark") { dismiss() } }
        ToolbarItem(placement: .confirmationAction) {
          let all = groups?.count ?? 0
          Button(all == 1 ? "OK" : "OK All \(all)") { answer { await teacher.grade("okAllGroups", assessment) } }
            .disabled(all == 0)
        }
      }
    }
    // Tall enough for every group: at half height the third was cut off.
    .presentationDetents([.large])
    .task { groups = await teacher.grade("asking", assessment) }
  }

  private var count: String {
    let all = groups?.count ?? 0
    return "\(all) \(all == 1 ? "Group" : "Groups") Asking"
  }

  private func row(_ group: AskingGroup) -> some View {
    VStack(alignment: .leading, spacing: 12) {
      Button {
        changing = group
      } label: {
        HStack(spacing: 8) {
          VStack(alignment: .leading, spacing: 2) {
            Text(group.names).font(.headline).foregroundStyle(Color.ink)
            Text(group.note).font(.subheadline).foregroundStyle(Color.ink2)
          }
          Spacer(minLength: 0)
          Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(.tertiary)
        }
        .contentShape(.rect)
      }
      .buttonStyle(.plain)
      .accessibilityLabel(group.names)
      .accessibilityValue(group.note)
      .accessibilityHint("Change who's in this group")
      HStack(spacing: 12) {
        Button {
          reply(group, false)
        } label: {
          word("Say No").foregroundStyle(Color.ink)
        }
        .buttonStyle(.bordered).tint(.gray)
        Button {
          reply(group, true)
        } label: {
          word("OK")
        }
        .buttonStyle(.borderedProminent)
      }
      .buttonBorderShape(.roundedRectangle(radius: 12))
    }
    .padding(.vertical, 6)
    .swipeActions(edge: .leading, allowsFullSwipe: true) {
      Button("OK", systemImage: "checkmark") { reply(group, true) }.tint(Color.action)
    }
    .swipeActions(edge: .trailing, allowsFullSwipe: true) {
      Button("Say No", systemImage: "xmark") { reply(group, false) }.tint(.gray)
    }
  }

  private func word(_ title: String) -> some View {
    Text(title).font(.body.weight(.semibold)).lineLimit(1).frame(maxWidth: .infinity, minHeight: 32)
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
      Section {
        ForEach(members) { member in
          Menu {
            Section("Move \(member.first) To") {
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
          } label: {
            HStack {
              Text(member.name).foregroundStyle(Color.ink)
              Spacer(minLength: 8)
              Image(systemName: "chevron.up.chevron.down").font(.footnote).foregroundStyle(.tertiary)
            }
            .contentShape(.rect)
          }
          .accessibilityHint("Move \(member.first) to another group")
        }
      } header: {
        Text("Tap a student to move them to another group.").font(.subheadline).foregroundStyle(Color.ink2)
          .textCase(nil)
      }
    }
    .navigationTitle("Change Group")
    .task { members = await teacher.grade("groupMoves", assessment, group.id) ?? [] }
  }
}
