import FullVisionKit
import SwiftUI

/// A starter as a row: its kind and its words.
struct StarterRow: View {
  let starter: Starter

  var body: some View {
    ObsBeside(spacing: 12) {
      TypeBlock(kind: starter.sentiment, word: starter.kindLabel)
      Text(starter.text).foregroundStyle(Color.ink).multilineTextAlignment(.leading)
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
  let draft: ObsDraft
  let pick: (Starter) -> Void
  @Environment(Teacher.self) private var teacher
  @Environment(\.dismiss) private var dismiss
  @State private var starters = Starters()
  @State private var saving = false
  @State private var words = ""

  var body: some View {
    List {
      Section(starters.suggested ? "Suggestions" : "Most Used") {
        ForEach(starters.items) { starter in
          Button {
            pick(starter)
            dismiss()
          } label: {
            StarterRow(starter: starter)
          }
          .buttonStyle(.plain)
        }
      }
      Section {
        Button("Save Starter", systemImage: "plus") {
          Task {
            words = await teacher.starterText(draft)
            saving = true
          }
        }
        .disabled(draft.text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
        NavigationLink("Edit My Starters…") { MyStartersView() }
      }
    }
    .navigationTitle("Starters").navigationBarTitleDisplayMode(.inline)
    .task(id: teacher.version) { starters = await teacher.engine.starters() ?? starters }
    .alert("Save as Starter", isPresented: $saving) {
      TextField("Starter", text: $words)
      Button("Cancel", role: .cancel) {}
      Button("Save Starter") {
        Task { await teacher.saveStarter(nil, text: words, kind: draft.sentiment, context: draft.context) }
      }
    } message: {
      Text("Leave out student names so it works for anyone.")
    }
  }
}

/// The teacher's own starters, to change, delete or add to.
struct MyStartersView: View {
  @Environment(Teacher.self) private var teacher
  @State private var starters = Starters()
  @State private var editing: Edited?
  @State private var deleting: Starter?

  struct Edited: Identifiable {
    let id = UUID()
    let starter: Starter?
  }

  private var own: [Starter] { starters.suggested ? [] : starters.items }

  var body: some View {
    List {
      if own.isEmpty { Text("You have no sentence starters yet.").foregroundStyle(Color.ink2) }
      ForEach(own) { starter in
        Button {
          editing = Edited(starter: starter)
        } label: {
          StarterRow(starter: starter)
        }
        .buttonStyle(.plain)
        .swipeActions {
          Button("Delete", systemImage: "trash.fill", role: .destructive) { deleting = starter }.tint(.red)
        }
      }
    }
    .navigationTitle("My Starters").navigationBarTitleDisplayMode(.inline)
    .toolbar { Button("Add Starter", systemImage: "plus") { editing = Edited(starter: nil) } }
    .task(id: teacher.version) { starters = await teacher.engine.starters() ?? starters }
    .sheet(item: $editing) { StarterForm(starter: $0.starter) }
    .alert("Delete This Starter?", isPresented: .presence($deleting), presenting: deleting) { starter in
      Button("Cancel", role: .cancel) {}
      Button("Delete", role: .destructive) { Task { await teacher.removeStarter(starter.key) } }
    } message: { starter in
      let words = starter.text.count > 60 ? starter.text.prefix(59) + "…" : starter.text
      Text("Are you sure you want to delete “\(words)”?")
    }
  }
}

private struct StarterForm: View {
  let starter: Starter?
  @Environment(Teacher.self) private var teacher
  @Environment(\.dismiss) private var dismiss
  @State private var text = ""
  @State private var kind: String?

  var body: some View {
    NavigationStack {
      Form {
        Section {
          TextField("Starter", text: $text, axis: .vertical).lineLimit(2...)
        } header: {
          TypeChoices(kind: $kind)
        }
      }
      .navigationTitle(starter == nil ? "Add Starter" : "Edit Starter").navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
        ToolbarItem(placement: .confirmationAction) {
          Button("Save") {
            Task {
              await teacher.saveStarter(starter?.key, text: text, kind: kind, context: starter?.context)
              dismiss()
            }
          }
          .disabled(text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
        }
      }
      .onAppear { (text, kind) = (starter?.text ?? "", starter?.sentiment) }
    }
    .halfSheet([.medium])
  }
}
