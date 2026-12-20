import FullVisionKit
import SwiftUI

/// Who has seen a bulletin (teacher-mobile/bulletins-seen.ts): Not Seen Yet with Show It Again, who answered what, who
/// is not counted, and Show Who Has Seen It.
struct BulletinSeenSheet: View {
  struct Student: Decodable, Identifiable {
    let id: String
    let name: String
  }
  struct Reaction: Decodable {
    let word: String
    let who: [Student]
  }
  struct Seen: Decodable {
    let ok: Bool
    let title: String
    let notSeen: [Student]
    let seen: [Student]
    let reactions: [Reaction]
    let paused: [Student]
    let noCard: [Student]
  }

  let model: Bulletins
  let item: BulletinItem
  @Environment(Teacher.self) private var teacher
  @Environment(\.dismiss) private var dismiss
  @State private var data: Seen?
  @State private var shownAgain = false
  @State private var open = false
  @State private var deleting = false

  var body: some View {
    NavigationStack {
      List {
        if let data {
          if data.ok { groups(data) } else { Text("This shows once you’re back online.") }
        }
        Section {
          Button("Delete This Bulletin", systemImage: "trash", role: .destructive) { deleting = true }
        }
      }
      .navigationTitle(data.map { $0.title.isEmpty ? item.seen.main : $0.title } ?? item.seen.main)
      .navigationBarTitleDisplayMode(.inline)
      .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
    }
    .task(id: teacher.version) {
      data = try? await teacher.engine.value(Seen.self, BulletinScript.seen(model.cid, item.id))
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

  @ViewBuilder private func groups(_ data: Seen) -> some View {
    if !data.notSeen.isEmpty {
      Section("Not Seen Yet") {
        names(data.notSeen)
        Button(shownAgain ? "Shown Again" : "Show It Again", systemImage: "bell") {
          shownAgain = true
          Task { _ = await model.send(BulletinScript.showAgain(model.cid, item.id)) }
        }
        .disabled(shownAgain)
        .accessibilityLabel(
          shownAgain ? "Shown Again" : "Show It Again to " + data.notSeen.map(\.name).formatted(.list(type: .and)))
      }
    }
    ForEach(data.reactions, id: \.word) { group($0.word, $0.who) }
    group("Page Paused", data.paused)
    group("No Card Yet", data.noCard)
    if !data.seen.isEmpty {
      Section { DisclosureGroup("Show Who Has Seen It", isExpanded: $open) { names(data.seen) } }
    }
  }

  @ViewBuilder private func group(_ head: String, _ who: [Student]) -> some View {
    if !who.isEmpty { Section(head) { names(who) } }
  }

  private func names(_ who: [Student]) -> some View {
    ForEach(who) { Text(verbatim: $0.name) }
  }
}
