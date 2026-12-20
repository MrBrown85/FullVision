import FullVisionKit
import SwiftUI

/// A tap on a student's face (teacher-mobile/tab-observe.ts, presentQuickMenu): Write Your Own…, then the starters,
/// each posted in one tap.
struct QuickMenu: View {
  let student: ObsStudent
  let write: () -> Void
  let post: (Starter) async -> Void
  @Environment(Teacher.self) private var teacher
  @Environment(\.dismiss) private var dismiss
  @State private var starters = Starters()
  @State private var posting = false

  var body: some View {
    NavigationStack {
      List {
        Button(action: write) {
          HStack {
            Text("Write Your Own…").foregroundStyle(Color.ink)
            Spacer()
            Chevron()
          }
        }
        Section {
          ForEach(starters.items) { starter in
            Button {
              // One tap posts: a second, while it saves, would post it twice.
              posting = true
              Task { await post(starter) }
            } label: {
              ObsBeside {
                StarterRow(starter: starter)
                Text("Post").font(.subheadline.bold()).foregroundStyle(Color.action)
              }
            }
            .disabled(posting)
          }
        } footer: {
          if starters.suggested { Text("To keep one of your own, turn on Also Save as Starter when you write it.") }
        }
      }
      .navigationTitle(student.name).navigationBarTitleDisplayMode(.inline)
      .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } }
    }
    .presentationDetents([.medium, .large])
    .task { starters = await teacher.engine.starters() ?? starters }
  }
}
