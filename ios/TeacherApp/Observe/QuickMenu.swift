import FullVisionKit
import SwiftUI
import TeacherKit

/// A tap on a student's face (teacher-mobile/tab-observe.ts, presentQuickMenu): Write Your Own…, then the starters,
/// each posted in one tap.
struct QuickMenu: View {
  let student: Door.Student
  let write: () -> Void
  let post: (Door.Starter) async -> Void
  @Environment(Teacher.self) private var teacher
  @Environment(\.dismiss) private var dismiss
  @State private var starters: Rules.PhoneStarters?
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
          ForEach(starters?.starters ?? [], id: \.starter.id) { row in
            Button {
              // One tap posts: a second, while it saves, would post it twice.
              posting = true
              Task { await post(row.starter) }
            } label: {
              ObsBeside {
                StarterRow(row: row)
                Text("Post").font(.subheadline.bold()).foregroundStyle(Color.action)
              }
            }
            .disabled(posting)
          }
        } footer: {
          if starters?.areSuggested == true {
            Text("To keep one of your own, turn on Also Save as Starter when you write it.")
          }
        }
      }
      .navigationTitle(student.name).navigationBarTitleDisplayMode(.inline)
      .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } }
    }
    .halfSheet()
    .task { starters = await teacher.starters() ?? starters }
  }
}
