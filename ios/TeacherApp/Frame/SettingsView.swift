import FullVisionKit
import SwiftUI

/// Settings, as far as Stage 1 goes: who is signed in and Sign Out, or in Demo Mode, Reset Demo Data and Leave Demo
/// Mode. A stage's own settings are a view in its folder, listed here.
struct SettingsView: View {
  @Environment(Teacher.self) private var teacher
  @Environment(\.dismiss) private var dismiss
  /// What signing out now would lose.
  @State private var unsent: String?
  @State private var resetting = false
  @State private var deleting = false

  var body: some View {
    NavigationStack {
      Form {
        GradeSettings()
        PrivacyPolicy()
        if teacher.isDemo {
          demo
        } else {
          account
          Section { Button("Delete Account", systemImage: "trash", role: .destructive) { deleting = true } }
        }
      }
      .navigationTitle("Settings")
      .toolbar { Button("Done", systemImage: "checkmark") { dismiss() } }
      .sheet(isPresented: $deleting) { DeleteAccountView() }
    }
  }

  @ViewBuilder private var account: some View {
    if case .signedIn(let session) = teacher.account.state {
      Section("Signed In") { Label(session.email, systemImage: "person.crop.circle") }
    }
    Section {
      Button("Sign Out", systemImage: "rectangle.portrait.and.arrow.right", role: .destructive) {
        Task { unsent = await teacher.signOut() }
      }
    }
    .alert(
      "Unsaved Changes", isPresented: .constant(unsent != nil),
      actions: {
        Button("Sign Out Anyway", role: .destructive) { Task { _ = await teacher.signOut(force: true) } }
        Button("Cancel", role: .cancel) { unsent = nil }
      },
      message: { Text(unsent ?? "") })
  }

  @ViewBuilder private var demo: some View {
    Section("Demo Mode") {
      Button("Reset Demo Data", systemImage: "arrow.counterclockwise") { resetting = true }
      Button("Leave Demo Mode", systemImage: "rectangle.portrait.and.arrow.right") {
        Task { await teacher.leaveDemo() }
      }
    }
    .confirmationDialog("Reset Demo Data?", isPresented: $resetting, titleVisibility: .visible) {
      Button("Reset", role: .destructive) {
        Task {
          await teacher.resetDemo()
          dismiss()
        }
      }
    } message: {
      Text("Every change made in Demo Mode is undone, and the sample class starts again.")
    }
  }
}
