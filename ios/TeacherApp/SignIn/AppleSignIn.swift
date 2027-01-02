import AuthenticationServices
import FullVisionKit
import SwiftUI
import TeacherKit

/// Apple's own button, as big as Continue with Google. `found` hears who came back, `failed` what went wrong, in words, or
/// nil when the teacher closed Apple's sheet.
struct AppleButton: View {
  @Environment(Teacher.self) private var teacher
  let found: (Auth.FromApple, _ name: String) async -> Void
  let failed: (String?) -> Void
  @State private var nonce = ""
  /// As tall as the buttons beside it. Apple sizes the words to the button, and they must still fit across.
  @ScaledMetric private var height = 58.0

  var body: some View {
    SignInWithAppleButton(.continue) { request in
      nonce = Auth.nonce()
      request.requestedScopes = [.fullName, .email]
      request.nonce = Auth.hashed(nonce)
    } onCompletion: { answer in
      Task { await take(answer) }
    }
    .signInWithAppleButtonStyle(.black)
    .frame(maxWidth: .infinity).frame(height: min(height, 84))
    .clipShape(.rect(cornerRadius: 12))
  }

  private func take(_ answer: Result<ASAuthorization, any Error>) async {
    switch answer {
    case .failure(let error):
      let isClosed = (error as? ASAuthorizationError)?.code == .canceled
      failed(isClosed ? nil : "Apple sign-in didn't finish. Try again.")
    case .success(let authorization):
      guard let apple = authorization.credential as? ASAuthorizationAppleIDCredential,
        let token = apple.identityToken.flatMap({ String(bytes: $0, encoding: .utf8) })
      else { return failed("Apple sign-in didn't finish. Try again.") }
      // Apple gives the name the first time only.
      let name = apple.fullName.map { $0.formatted() } ?? ""
      do {
        let code = apple.authorizationCode.flatMap { String(bytes: $0, encoding: .utf8) }
        await found(try await teacher.account.auth.apple(token: token, nonce: nonce, code: code), name)
      } catch {
        failed(error.message)
      }
    }
  }
}

/// Back from Apple with no account to open. Nothing is made until they say so, as on the web page (app/sign-in/NewAccount.tsx).
struct NewAccountView: View {
  @Environment(Teacher.self) private var teacher
  @Environment(\.dismiss) private var dismiss
  let session: TeacherSession
  @State var name: String
  @State private var isBusy = false
  @State private var problem: String?

  var body: some View {
    Screen {
      Text("Create a New Account?").font(.title.bold()).padding(.top, 32)
      Card {
        VStack(alignment: .leading, spacing: 12) {
          Text("No FullVision account matches this Apple sign-in.")
          TextField("Display Name", text: $name).textContentType(.name).modifier(Field())
          if let problem { Message(text: problem) }
          BigButton("Create a New Account", systemImage: "person.badge.plus", prominent: true, busy: isBusy) {
            Task { await create() }
          }
          BigButton("I Already Have One", systemImage: "chevron.backward") {
            Task { await teacher.account.auth.leave(session) }
            dismiss()
          }
          .tint(.actionOnTint)
          .disabled(isBusy)
        }
      }
    }
    .navigationBarBackButtonHidden()
  }

  private func create() async {
    guard !name.trimmed.isEmpty else {
      problem = "Type your name."
      return
    }
    (isBusy, problem) = (true, nil)
    defer { isBusy = false }
    do {
      await teacher.signedIn(try await teacher.account.auth.named(session, name.trimmed))
    } catch {
      problem = error.message
    }
  }
}

/// Someone Apple has signed in who has no account yet.
struct Stranger: Hashable {
  let session: TeacherSession
  let name: String
  static func == (one: Stranger, other: Stranger) -> Bool { one.session == other.session }
  func hash(into hasher: inout Hasher) { hasher.combine(session.userID) }
}
