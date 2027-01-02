import FullVisionKit
import SwiftUI
import TeacherKit

/// Sign In, as the phone page offers it (teacher-mobile/index.html): email and password, Forgot Password?, Continue
/// with Google or Apple, Create Account and Try Demo Mode.
struct SignInView: View {
  @Environment(Teacher.self) private var teacher
  @State private var email = ""
  @State private var password = ""
  @State private var busy = false
  @State private var problem: String?
  @State private var said: String?
  @State private var creating = false
  @State private var stranger: Stranger?

  var body: some View {
    NavigationStack {
      Screen {
        Text("FullVision").font(.largeTitle.bold()).padding(.top, 32)
        Card {
          VStack(alignment: .leading, spacing: 12) {
            TextField("Email", text: $email).textContentType(.username).keyboardType(.emailAddress)
              .textInputAutocapitalization(.never).autocorrectionDisabled().modifier(Field())
            SecureField("Password", text: $password).textContentType(.password).modifier(Field())
            BigButton("Sign In", systemImage: "person.crop.circle", prominent: true, busy: busy) {
              Task { await signIn() }
            }
            Button("Forgot Password?", systemImage: "key") { Task { await forgot() } }
            if let problem { Message(text: problem) }
            if let said { Said(text: said) }
          }
        }
        Card {
          VStack(spacing: 12) {
            BigButton("Continue with Google", systemImage: "globe") { Task { await google() } }
            AppleButton(found: fromApple) { (problem, said) = ($0, nil) }
            BigButton("Create Account", systemImage: "person.badge.plus") { creating = true }
            BigButton("Try Demo Mode", systemImage: "play.rectangle") { Task { await teacher.startDemo() } }
          }
          .tint(.actionOnTint)
        }
      }
      .navigationDestination(isPresented: $creating) { CreateAccountView(email: email) }
      .navigationDestination(item: $stranger) { NewAccountView(session: $0.session, name: $0.name) }
    }
  }

  private func signIn() async {
    guard !email.trimmed.isEmpty, !password.isEmpty else {
      problem = "Type your email and password, then tap Sign In."
      return
    }
    await attempt { try await teacher.account.auth.signIn(email: email.trimmed, password: password) }
  }

  private func google() async {
    guard let anchor = UIApplication.shared.anyWindow else { return }
    await attempt { try await teacher.account.auth.google(from: anchor) }
  }

  private func fromApple(_ who: Auth.FromApple, _ name: String) async {
    (problem, said) = (nil, nil)
    switch who {
    case .hasAccount(let session): await teacher.signedIn(session)
    case .hasNone(let session): stranger = Stranger(session: session, name: name)
    }
  }

  private func attempt(_ work: () async throws -> TeacherSession) async {
    (busy, problem, said) = (true, nil, nil)
    defer { busy = false }
    do {
      await teacher.signedIn(try await work())
    } catch let refused as Auth.Problem {
      problem =
        refused.code == "email_not_confirmed"
        ? "Confirm your email first: open the link FullVision sent you, then sign in." : refused.message
    } catch {
      problem = nil  // the teacher closed Google's sheet
    }
  }

  private func forgot() async {
    guard !email.trimmed.isEmpty else {
      problem = "Type your email above, then tap Forgot Password? again."
      return
    }
    do {
      try await teacher.account.auth.recover(email: email.trimmed)
      (problem, said) = (nil, "Check your email for a link to set a new password.")
    } catch {
      problem = error.message
    }
  }
}

extension Color {
  /// FullVision's blue, darker, for words on a button's pale blue: the plain blue there is just under 4.5 to 1.
  static let actionOnTint = Color(hex: 0x00519F)
}

extension String {
  var trimmed: String { trimmingCharacters(in: .whitespacesAndNewlines) }
}

extension UIApplication {
  /// The window a sign-in sheet opens over.
  var anyWindow: UIWindow? {
    connectedScenes.compactMap { ($0 as? UIWindowScene)?.keyWindow }.first
  }
}
