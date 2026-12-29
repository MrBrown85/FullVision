import FullVisionKit
import SwiftUI
import TeacherKit

/// A starter as a row: its kind and its words.
struct StarterRow: View {
  let row: Rules.PhoneStarter

  var body: some View {
    ObsBeside(spacing: 12) {
      TypeBlock(kind: row.starter.type?.rawValue, word: row.typeName)
      Text(row.starter.text).foregroundStyle(Color.ink).multilineTextAlignment(.leading)
        .fixedSize(horizontal: false, vertical: true)
      Spacer(minLength: 0)
    }
    .contentShape(.rect)
  }
}

/// New Observation's Starters: Most Used (or the six Suggestions) to pick from, Save Starter for what is in the box,
/// and Edit My Starters….
struct StartersView: View {
  /// What Save Starter starts with: the words in the box, without the students' names.
  @Binding var draft: Rules.Draft
  @Environment(Teacher.self) private var teacher
  @Environment(\.dismiss) private var dismiss
  @State private var starters: Rules.PhoneStarters?
  @State private var saving = false
  /// The one to save, with its words as they are typed.
  @State private var starter = Door.NewStarter(text: "", type: nil, context: nil, tagIds: [])

  var body: some View {
    List {
      Section(starters?.areSuggested == false ? "Most Used" : "Suggestions") {
        ForEach(starters?.starters ?? [], id: \.starter.id) { row in
          Button {
            Task {
              draft = (try? await teacher.door.rules.phoneStarterTook(draft, starter: row.starter)) ?? draft
              dismiss()
            }
          } label: {
            StarterRow(row: row)
          }
          .buttonStyle(.plain)
        }
      }
      Section {
        Button("Save Starter", systemImage: "plus") {
          Task {
            guard let made = try? await teacher.door.rules.starterOf(draft) else { return }
            (starter, saving) = (made, true)
          }
        }
        .disabled(draft.text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
        NavigationLink("Edit My Starters…") { MyStartersView() }
      }
    }
    .navigationTitle("Starters").navigationBarTitleDisplayMode(.inline)
    .task(id: teacher.version) { starters = await teacher.starters() ?? starters }
    .alert("Save as Starter", isPresented: $saving) {
      TextField("Starter", text: $starter.text)
      Button("Cancel", role: .cancel) {}
      Button("Save Starter") {
        Task { draft = ((try? await teacher.door.rules.starterKept(draft, starter: starter)) ?? nil) ?? draft }
      }
    } message: {
      Text("Leave out student names so it works for anyone.")
    }
  }
}

/// The teacher's own starters, to change, delete or add to.
struct MyStartersView: View {
  @Environment(Teacher.self) private var teacher
  @State private var starters: Rules.PhoneStarters?
  @State private var editing: Edited?
  @State private var deleting: Door.Starter?

  struct Edited: Identifiable {
    let id = UUID()
    let starter: Door.Starter?
  }

  private var own: [Rules.PhoneStarter] { starters?.areSuggested == false ? starters?.starters ?? [] : [] }

  var body: some View {
    List {
      if starters != nil, own.isEmpty { Text("You have no sentence starters yet.").foregroundStyle(Color.ink2) }
      ForEach(own, id: \.starter.id) { row in
        Button {
          editing = Edited(starter: row.starter)
        } label: {
          StarterRow(row: row)
        }
        .buttonStyle(.plain)
        .swipeActions {
          Button("Delete", systemImage: "trash.fill", role: .destructive) { deleting = row.starter }.tint(.red)
        }
      }
    }
    .navigationTitle("My Starters").navigationBarTitleDisplayMode(.inline)
    .toolbar { Button("Add Starter", systemImage: "plus") { editing = Edited(starter: nil) } }
    .task(id: teacher.version) { starters = await teacher.starters() ?? starters }
    .sheet(item: $editing) { StarterForm(starter: $0.starter) }
    .alert("Delete This Starter?", isPresented: .presence($deleting), presenting: deleting) { starter in
      Button("Cancel", role: .cancel) {}
      Button("Delete", role: .destructive) { Task { _ = try? await teacher.door.removeStarter(starter.id) } }
    } message: { starter in
      let words = starter.text.count > 60 ? starter.text.prefix(59) + "…" : starter.text
      Text("Are you sure you want to delete “\(words)”?")
    }
  }
}

private struct StarterForm: View {
  let starter: Door.Starter?
  @Environment(Teacher.self) private var teacher
  @Environment(\.dismiss) private var dismiss
  @State private var words = Door.NewStarter(text: "", type: nil, context: nil, tagIds: [])

  var body: some View {
    NavigationStack {
      Form {
        Section {
          TextField("Starter", text: $words.text, axis: .vertical).lineLimit(2...)
        } header: {
          TypeChoices(kind: $words.type)
        }
      }
      .navigationTitle(starter == nil ? "Add Starter" : "Edit Starter").navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
        ToolbarItem(placement: .confirmationAction) {
          Button("Save") {
            Task {
              if let id = starter?.id {
                _ = try? await teacher.door.changeStarter(id, starter: words)
              } else {
                _ = try? await teacher.door.addStarter(words)
              }
              dismiss()
            }
          }
          .disabled(words.text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
        }
      }
      .onAppear { words = starter?.words ?? words }
    }
    .halfSheet([.medium])
  }
}
