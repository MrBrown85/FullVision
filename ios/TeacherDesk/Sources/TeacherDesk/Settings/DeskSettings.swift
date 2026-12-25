import SwiftUI
import TeacherKit

/// The app's Settings window (⌘,): the teacher's own name, email and password, each changed in a sheet of its own. The
/// words round them are the web's Settings page's (features/settings/web/).
public struct DeskSettings: View {
  @Environment(\.scenePhase) private var scenePhase
  private let desk: Desk
  @State private var account: Door.Account?
  @State private var changing: AccountChange?
  /// The change made last, and what came of it.
  @State private var done: AccountChange?

  public init(desk: Desk) { self.desk = desk }

  public var body: some View {
    Form {
      if let account {
        Section {
          row(.name, account.name)
          row(.email, account.email, waiting: account)
          row(.password, "")
        }
        Section { PasswordLink(steps: SignInSteps(desk, email: account.email)).id(account.email) }
        Section {
          Text(
            """
            To delete your account, write to [colin.brown04@gmail.com](mailto:colin.brown04@gmail.com). \
            The [Privacy Policy](https://fullvision.ca/privacy.html) says what happens then.
            """)
        }
      } else {
        Text(
          "A signed-in teacher changes their name, email and password here."
            + (desk.isDemo ? " Demo Mode has no account, so there is nothing to change." : ""))
      }
    }
    .formStyle(.grouped)
    .frame(width: 500)
    .fixedSize(horizontal: false, vertical: true)
    .deskLook()
    .task(id: desk.version) { account = try? await desk.door.readAccount() }
    .sheet(item: $changing) { change in
      ChangeSheet(change: change, desk: desk) { done = change }
    }
    .onChange(of: scenePhase) { _, now in
      if now == .active { Task { await desk.lookForNewEmail() } }
    }
  }

  private func row(_ what: Rules.Changing, _ value: String, waiting: Door.Account? = nil) -> some View {
    LabeledContent {
      Text(value).textSelection(.enabled)
      Button("Change…") { changing = AccountChange(what, for: account) }
        .accessibilityLabel("Change \(what.title)…")
    } label: {
      Text(what.title)
      if let waiting, !waiting.newEmail.isEmpty {
        Text(
          """
          Waiting for you to open the link sent to \(waiting.newEmail). If \(waiting.email) gets a link too, \
          open both. Changing your password cancels this.
          """)
      } else if let done, done.what == what {
        Text(done.said?.news ?? "")
      }
    }
  }
}

/// For a teacher who signs in with Google and has no password, or has forgotten it.
private struct PasswordLink: View {
  @State var steps: SignInSteps

  var body: some View {
    LabeledContent {
      Button("Email Me a Link") { Task { await steps.sendResetLink() } }.disabled(steps.isBusy)
    } label: {
      Text("No Password?")
      Text("If you sign in with Google, or have forgotten your password, we’ll email you a link to choose one.")
      if let words = steps.problem ?? steps.news {
        Text(words).foregroundStyle(steps.problem == nil ? Look.score3Text : Look.danger)
      }
    }
    .spoken(steps.problem ?? steps.news)
  }
}

extension View {
  /// VoiceOver says the words as they change.
  func spoken(_ words: String?) -> some View {
    onChange(of: words) { _, now in
      if let now { AccessibilityNotification.Announcement(now).post() }
    }
  }
}
