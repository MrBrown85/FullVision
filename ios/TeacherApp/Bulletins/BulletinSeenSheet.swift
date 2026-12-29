import FullVisionKit
import SwiftUI
import TeacherKit

/// Who has seen a bulletin (teacher-mobile/bulletins-seen.ts): Not Seen Yet with Show It Again, who answered what, who
/// is not counted, and Show Who Has Seen It.
struct BulletinSeenSheet: View {
  let model: Bulletins
  let item: Rules.PhoneBulletin
  @Environment(Teacher.self) private var teacher
  @Environment(\.dismiss) private var dismiss
  @State private var data: Door.WhoHasSeen?
  @State private var failed = false
  @State private var shownAgain = false
  @State private var open = false
  @State private var deleting = false

  var body: some View {
    NavigationStack {
      List {
        if let data { groups(data) } else if failed { Text("This shows once you’re back online.") }
        Section {
          Button("Delete This Bulletin", systemImage: "trash", role: .destructive) { deleting = true }
        }
      }
      .navigationTitle(item.spokenSeen.components(separatedBy: " · ").first ?? "")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
    }
    .task(id: teacher.version) {
      guard let classId = model.classId else { return }
      data = (try? await teacher.door.whoHasSeen(classId, id: item.id)) ?? nil
      failed = data == nil
    }
    .alert("Delete This Bulletin?", isPresented: $deleting) {
      Button("Cancel", role: .cancel) {}
      Button("Delete", role: .destructive) {
        dismiss()
        Task { await model.delete(item) }
      }
    } message: {
      Text("It is removed from every student’s phone, with who has seen it. This cannot be undone.")
    }
  }

  @ViewBuilder private func groups(_ data: Door.WhoHasSeen) -> some View {
    if !data.notSeen.isEmpty {
      Section("Not Seen Yet") {
        names(data.notSeen)
        Button(shownAgain ? "Shown Again" : "Show It Again", systemImage: "bell") {
          shownAgain = true
          Task {
            if let classId = model.classId { _ = try? await teacher.door.remindOf(classId, id: item.id, students: []) }
          }
        }
        .disabled(shownAgain)
        .accessibilityLabel(
          shownAgain ? "Shown Again" : "Show It Again to " + data.notSeen.map(\.name).formatted(.list(type: .and)))
      }
    }
    ForEach(data.reactions, id: \.name) { group($0.emoji + " " + $0.name, $0.by) }
    group("Page Paused", data.pausedStudents)
    group("No Card Yet", data.studentsWithoutCard)
    if !data.seen.isEmpty {
      Section { DisclosureGroup("Show Who Has Seen It", isExpanded: $open) { names(data.seen) } }
    }
  }

  @ViewBuilder private func group(_ head: String, _ who: [Door.Person]) -> some View {
    if !who.isEmpty { Section(head) { names(who) } }
  }

  private func names(_ who: [Door.Person]) -> some View {
    ForEach(who) { Text(verbatim: $0.name) }
  }
}
