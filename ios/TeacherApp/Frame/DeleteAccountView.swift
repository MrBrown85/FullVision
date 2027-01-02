import FullVisionKit
import SwiftUI
import TeacherKit

/// Delete Account's one screen (Colin, Jan 1 2027): what goes and when, in the door's words, Delete Account and Cancel.
struct DeleteAccountView: View {
  @Environment(Teacher.self) private var teacher
  @Environment(\.dismiss) private var dismiss
  @State private var words = ""
  /// What deleting now would lose.
  @State private var lost: String?
  @State private var problem: String?
  @State private var isBusy = false

  var body: some View {
    NavigationStack {
      ScrollView {
        VStack(alignment: .leading, spacing: 16) {
          Text(words)
          if let problem { Message(text: problem) }
          BigButton("Delete Account", systemImage: "trash", prominent: true) { delete() }
            .tint(Color.missing).disabled(isBusy || words.isEmpty)
          BigButton("Cancel", systemImage: "xmark") { dismiss() }.disabled(isBusy)
        }
        .padding(24)
      }
      .background(Color.page)
      .navigationTitle("Delete Account")
      .navigationBarTitleDisplayMode(.inline)
    }
    .interactiveDismissDisabled(isBusy)
    .task { words = (try? await teacher.door.deletionWords()) ?? "" }
    .alert(
      "Unsaved Changes", isPresented: .constant(lost != nil),
      actions: {
        Button("Delete Account", role: .destructive) {
          lost = nil
          delete(force: true)
        }
        Button("Cancel", role: .cancel) { lost = nil }
      },
      message: { Text(lost ?? "") })
  }

  private func delete(force: Bool = false) {
    (isBusy, problem) = (true, nil)
    Task {
      let done = await teacher.deleteAccount(force: force)
      (isBusy, lost, problem) = (false, done.lost, done.problem)
    }
  }
}
