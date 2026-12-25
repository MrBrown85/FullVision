import SwiftUI
import TeacherKit

/// The app's Settings window (⌘,): the teacher's own name, email and password, a card each with its form open, as the web's
/// Settings page has them (features/settings/web/).
public struct DeskSettings: View {
  @Environment(\.scenePhase) private var scenePhase
  private let desk: Desk
  @State private var account: Door.Account?

  public init(desk: Desk) { self.desk = desk }

  public var body: some View {
    Group {
      if let account {
        ScrollView {
          cards(account).padding(
            EdgeInsets(top: Look.space6, leading: Look.space4, bottom: Look.space10, trailing: Look.space4))
        }
        .frame(minHeight: 420, idealHeight: 700, maxHeight: .infinity)
      } else {
        Text(
          "A signed-in teacher changes their name, email and password here."
            + (desk.isDemo ? " Demo Mode has no account, so there is nothing to change." : "")
        )
        .font(.system(size: Look.textBase))
        .fixedSize(horizontal: false, vertical: true)
        .padding(Look.space6)
        .frame(maxWidth: .infinity, alignment: .leading)
      }
    }
    .frame(width: 520)
    .foregroundStyle(Look.text)
    .background(Look.bg)
    .task(id: desk.version) { account = try? await desk.door.readAccount() }
    .onChange(of: scenePhase) { _, now in
      if now == .active { Task { await desk.lookForNewEmail() } }
    }
  }

  private func cards(_ account: Door.Account) -> some View {
    VStack(alignment: .leading, spacing: Look.space4) {
      ChangeForm(desk: desk, change: AccountChange(.name, for: account))
      // A new email, once its link is opened, starts these again.
      Group {
        ChangeForm(desk: desk, waiting: account.newEmail, change: AccountChange(.email, for: account))
        ChangeForm(desk: desk, change: AccountChange(.password, for: account))
        PasswordLink(steps: SignInSteps(desk, email: account.email))
      }
      .id(account.email)
      SettingsPart {
        Text(
          """
          To delete your account, write to [colin.brown04@gmail.com](mailto:colin.brown04@gmail.com). \
          The [Privacy Policy](https://fullvision.ca/privacy.html) says what happens then.
          """
        )
        .tint(Look.link)
      }
    }
  }
}

/// For a teacher who signs in with Google and has no password, or has forgotten it.
private struct PasswordLink: View {
  @State var steps: SignInSteps

  var body: some View {
    SettingsPart {
      Text("Do you sign in with Google, or have you forgotten your password? We’ll email you a link to choose one.")
      AccountSaid(problem: steps.problem ?? "", news: steps.problem == nil ? steps.news ?? "" : "")
      Button("Email Me a Link") { Task { await steps.sendResetLink() } }.disabled(steps.isBusy)
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel("No Password")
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
