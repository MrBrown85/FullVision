import FullVisionKit
import SwiftUI
import TeacherKit

/// Groups students made, asking for the teacher's OK (teacher-mobile/team-phone.ts). Laid out as Apple's Ask to Buy:
/// per group a quiet Say No and a solid OK, the names opening Change Group, and a swipe either way (design audit,
/// Dec 19).
struct GroupsAskingView: View {
  let assessment: Door.AssessmentId
  let title: String
  @Environment(Teacher.self) private var teacher
  @Environment(\.dismiss) private var dismiss
  @State private var groups: [Rules.PhoneAsking]?
  @State private var changing: Rules.PhoneAsking?

  var body: some View {
    NavigationStack {
      List {
        Section {
          ForEach(groups ?? [], id: \.group.team) { row($0) }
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
          Button(all == 1 ? "OK" : "OK All \(all)") { answer { try await $0.phoneGroupsOked($1, id: assessment) } }
            .disabled(all == 0)
        }
      }
    }
    // Tall enough for every group: at half height the third was cut off.
    .presentationDetents([.large])
    .task {
      guard let openClass = teacher.openClass else { return }
      groups = try? await teacher.door.rules.findPhoneAsking(openClass, id: assessment)
    }
  }

  private var count: String {
    let all = groups?.count ?? 0
    return "\(all) \(all == 1 ? "Group" : "Groups") Asking"
  }

  private func row(_ asked: Rules.PhoneAsking) -> some View {
    VStack(alignment: .leading, spacing: 12) {
      Button {
        changing = asked
      } label: {
        HStack(spacing: 8) {
          VStack(alignment: .leading, spacing: 2) {
            Text(asked.names).font(.headline).foregroundStyle(Color.ink)
            Text(asked.note).font(.subheadline).foregroundStyle(Color.ink2)
          }
          Spacer(minLength: 0)
          Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(.tertiary)
        }
        .contentShape(.rect)
      }
      .buttonStyle(.plain)
      .accessibilityLabel(asked.names)
      .accessibilityValue(asked.note)
      .accessibilityHint("Change who's in this group")
      HStack(spacing: 12) {
        Button {
          reply(asked, false)
        } label: {
          word("Say No").foregroundStyle(Color.ink)
        }
        .buttonStyle(.bordered).tint(.gray)
        Button {
          reply(asked, true)
        } label: {
          word("OK")
        }
        .buttonStyle(.borderedProminent)
      }
      .buttonBorderShape(.roundedRectangle(radius: 12))
    }
    .padding(.vertical, 6)
    .swipeActions(edge: .leading, allowsFullSwipe: true) {
      Button("OK", systemImage: "checkmark") { reply(asked, true) }.tint(Color.action)
    }
    .swipeActions(edge: .trailing, allowsFullSwipe: true) {
      Button("Say No", systemImage: "xmark") { reply(asked, false) }.tint(.gray)
    }
  }

  private func word(_ title: String) -> some View {
    Text(title).font(.body.weight(.semibold)).lineLimit(1).frame(maxWidth: .infinity, minHeight: 32)
  }

  private func reply(_ asked: Rules.PhoneAsking, _ ok: Bool) {
    answer { try await $0.phoneGroupAnswered($1, id: assessment, group: asked.group, isOk: ok) }
  }

  private func answer(_ send: @escaping (Rules, Door.ClassId) async throws -> [Rules.PhoneAsking]) {
    Task {
      guard let openClass = teacher.openClass, let now = try? await send(teacher.door.rules, openClass) else { return }
      groups = now
      if now.isEmpty { dismiss() }
    }
  }
}

/// Change Group: who moves, then where to.
private struct ChangeGroupView: View {
  let assessment: Door.AssessmentId
  let group: Rules.PhoneAsking
  let done: ([Rules.PhoneAsking]) -> Void
  @Environment(Teacher.self) private var teacher
  @Environment(\.dismiss) private var dismiss
  @State private var members: [Rules.PhoneMover] = []

  var body: some View {
    List {
      Section {
        ForEach(members) { member in
          if member.places.isEmpty {
            LabeledContent(member.name, value: "Graded").foregroundStyle(Color.ink)
          } else {
            mover(member)
          }
        }
      } header: {
        Text("Tap a student to move them to another group.").font(.subheadline).foregroundStyle(Color.ink2)
          .textCase(nil)
      }
    }
    .navigationTitle("Change Group")
    .task {
      guard let openClass = teacher.openClass else { return }
      let team = group.group.team
      members = (try? await teacher.door.rules.readPhoneMovers(openClass, id: assessment, team: team)) ?? []
    }
  }

  private func mover(_ member: Rules.PhoneMover) -> some View {
    Menu {
      Section("Move \(member.firstName) To") {
        ForEach(member.places, id: \.to) { place in
          Button(place.name) { Task { await move(member, to: place) } }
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
    .accessibilityHint("Move \(member.firstName) to another group")
  }

  private func move(_ member: Rules.PhoneMover, to place: Rules.PhonePlace) async {
    guard let openClass = teacher.openClass,
      let moved = try? await teacher.door.rules.phoneStudentMoved(
        openClass, id: assessment, studentId: member.id, to: place.to)
    else { return }
    done(moved)
    dismiss()
  }
}
