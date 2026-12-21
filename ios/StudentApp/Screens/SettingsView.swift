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
        Section { Button("Add Another Card", systemImage: "plus") { adding = true } }
        ReminderSetting(classes: page.reply.classes)
        Section {
          Label("Right Now, To Do, This Week and more", systemImage: "square.grid.2x2")
        } header: {
          Text("Widgets")
        } footer: {
          Text(
            "Hold your Home Screen, tap Edit, then Add Widget, and choose FullVision. Right Now shows the one thing that matters most. Drop one widget on another to stack them and swipe between them."
          )
        }
        // iOS locks any app itself, and also hides what the app's notices say, so FullVision keeps no lock of its own.
        Section {
          Label("Require Face ID", systemImage: "faceid")
        } header: {
          Text("Lock FullVision")
        } footer: {
          Text(
            "Touch and hold FullVision on your Home Screen, then tap Require Face ID. Your iPhone then asks for your face each time FullVision opens, and hides what its notices say."
          )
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
    Button("Sign Out", systemImage: "rectangle.portrait.and.arrow.right") { (loses, asking) = (atRisk, true) }
      .confirmationDialog("Sign Out?", isPresented: $asking, titleVisibility: .visible) {
        Button("Sign Out", role: .destructive) { session.signOut() }
      } message: {
        Text(loses + "You’ll need your card to open your page again.")
      }
  }
  /// What the device holds that the server does not have.
  private var atRisk: String {
    let all = [
      session.outbox.isEmpty ? "" : "work you haven’t finished handing in",
      session.drafts.isEmpty ? "" : "answers you haven’t sent",
      session.quizWaiting.isEmpty ? "" : "quiz answers that haven’t reached your teacher",
    ].filter { !$0.isEmpty }
    guard let last = all.last else { return "" }
    let list = all.count == 1 ? last : all.dropLast().joined(separator: ", ") + " and " + last
    return list.prefix(1).uppercased() + list.dropFirst() + " will be deleted. "
  }
}
