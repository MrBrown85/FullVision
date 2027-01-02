import FullVisionKit
import StudentAPI
import SwiftUI

struct SettingsView: View {
  let page: ClassPage
  @Environment(Session.self) private var session
  @Environment(\.dismiss) private var dismiss
  @State private var adding = false

  var body: some View {
    NavigationStack {
      List {
        Section { Label("Signed in as \(session.firstName)", systemImage: "person.crop.circle") }
        if page.reply.classes.count > 1 {
          Section("Switch Class") {
            Button {
              dismiss()
              session.showEveryClass()
            } label: {
              HStack {
                Label("All Classes", systemImage: "square.stack").foregroundStyle(Color.ink)
                Spacer()
                if session.everyClass {
                  Image(systemName: "checkmark").fontWeight(.semibold).foregroundStyle(Color.action)
                }
              }
              .contentShape(.rect)
            }
            .accessibilityAddTraits(session.everyClass ? .isSelected : [])
            ForEach(page.reply.classes, id: \.enrollment_id, content: row)
          }
        }
        Section { Button("Add Card", systemImage: "plus") { adding = true } }
        ReminderSetting(classes: page.reply.classes)
        Section {
          Label("Right Now, To Do, This Week, Bulletin, Returned Work, Reflect", systemImage: "square.grid.2x2")
        } header: {
          Text("Widgets")
        } footer: {
          Text("Home Screen › Touch and Hold › Edit › Add Widget › FullVision")
        }
        // iOS locks any app itself, and also hides what the app's notices say, so FullVision keeps no lock of its own.
        Section {
          Label("Require Face ID", systemImage: "faceid")
        } header: {
          Text("Face ID")
        } footer: {
          Text("Home Screen › Touch and Hold FullVision › Require Face ID")
        }
        if let demo = session.demo {
          Section("Demo Mode") {
            Picker(
              selection: Binding {
                demo
              } set: { grading in
                Task { await session.setDemo(grading) }
              }
            ) {
              ForEach(DemoClass.Grading.allCases) { Text($0.label).tag($0) }
            } label: {
              Label("Grading", systemImage: "percent")
            }
            Picker(
              selection: Binding {
                session.demoRecording
              } set: { sample in
                Task { await session.setDemo(demo, recording: sample) }
              }
            ) {
              ForEach(DemoClass.RecSample.allCases) { Text($0.label).tag($0) }
            } label: {
              Label("Sample Recording", systemImage: "waveform")
            }
          }
        }
        PrivacyPolicy()
        Section { SignOutButton().foregroundStyle(Color.missing, Color.missing) }
      }
      .navigationTitle("Settings")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .confirmationAction) { Button("Done", systemImage: "checkmark") { dismiss() } }
      }
      .sheet(isPresented: $adding) { CardView(adding: true) }
    }
    .halfSheet()
  }

  /// "2 new · 1 to do": its bulletins, then its work.
  private func counts(_ opened: OpenedClass) -> String {
    let new = session.bulletins?.newCount(in: opened.enrollment_id) ?? 0
    return [(new, "new"), (opened.to_do ?? 0, "to do")].filter { $0.0 > 0 }.map { "\($0) \($1)" }.joined(
      separator: " · ")
  }

  private func row(_ opened: OpenedClass) -> some View {
    let on = !session.everyClass && opened.enrollment_id == page.enrollment
    return Button {
      dismiss()
      Task { await session.switchClass(to: opened.enrollment_id) }
    } label: {
      HStack {
        VStack(alignment: .leading) {
          Text(opened.course.name)
          Text(ClassPage.blockWords(opened.course.block)).font(.subheadline).foregroundStyle(Color.ink2)
        }
        Spacer()
        Text(counts(opened)).font(.subheadline)
        if on { Image(systemName: "checkmark").fontWeight(.semibold).foregroundStyle(Color.action) }
      }
      .foregroundStyle(Color.ink)
      .contentShape(.rect)
    }
    .accessibilityAddTraits(on ? .isSelected : [])
  }
}

/// Asks first: the student needs their card to come back.
struct SignOutButton: View {
  @Environment(Session.self) private var session
  @State private var asking = false
  @State private var loses = ""

  var body: some View {
    Button("Sign Out", systemImage: "rectangle.portrait.and.arrow.right") { (loses, asking) = (session.atRisk, true) }
      .confirmationDialog("Sign Out?", isPresented: $asking, titleVisibility: .visible) {
        Button("Sign Out", role: .destructive) { session.signOut() }
      } message: {
        Text(loses + "Your card is required to sign in again.")
      }
  }
}

extension Session {
  /// What the device holds that the server does not have.
  var atRisk: String {
    let all = [
      outbox.isEmpty ? "" : "work not yet handed in",
      drafts.isEmpty ? "" : "answers not yet submitted",
      quizWaiting.isEmpty ? "" : "quiz answers your teacher has not received",
    ].filter { !$0.isEmpty }
    guard let last = all.last else { return "" }
    let list = all.count == 1 ? last : all.dropLast().joined(separator: ", ") + " and " + last
    return list.prefix(1).uppercased() + list.dropFirst() + " will be deleted. "
  }
}
