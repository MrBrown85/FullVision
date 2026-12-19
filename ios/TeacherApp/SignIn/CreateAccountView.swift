import FullVisionKit
import SwiftUI

/// Create Account, then Check Your Inbox (shared/sign-in.ts, signUpOutcome and startCheckInbox): Resend Email once a
/// minute, Use a Different Email, Back to Sign In.
struct CreateAccountView: View {
  @Environment(Teacher.self) private var teacher
  @Environment(\.dismiss) private var dismiss
  @State var email: String
  @State private var name = ""
  @State private var password = ""
  @State private var again = ""
  @State private var busy = false
  @State private var problem: String?
  @State private var inbox = false
  @State private var waitUntil = Date.distantPast

  var body: some View {
    Screen {
      if inbox { checkInbox } else { form }
    }
    .navigationTitle(inbox ? "Check Your Inbox" : "Create Account")
  }

  private var form: some View {
    Card {
      VStack(alignment: .leading, spacing: 12) {
        TextField("Display Name", text: $name).textContentType(.name).modifier(Field())
        TextField("Email", text: $email).textContentType(.username).keyboardType(.emailAddress)
          .textInputAutocapitalization(.never).autocorrectionDisabled().modifier(Field())
        SecureField("Password", text: $password).textContentType(.newPassword).modifier(Field())
        SecureField("Confirm Password", text: $again).textContentType(.newPassword).modifier(Field())
        BigButton("Create Account", systemImage: "person.badge.plus", prominent: true, busy: busy) {
          Task { await create() }
        }
        if let problem { Message(text: problem) }
      }
    }
  }

  private var checkInbox: some View {
    Card {
      VStack(alignment: .leading, spacing: 12) {
        Text("FullVision sent a link to \(email.trimmed). Open it to finish making your account, then sign in.")
        TimelineView(.periodic(from: .now, by: 1)) { context in
          let left = Int(waitUntil.timeIntervalSince(context.date).rounded(.up))
          BigButton(left > 0 ? "Resend Email (\(left))" : "Resend Email", systemImage: "envelope") {
            Task { await resend() }
          }
          .disabled(left > 0)
        }
        Group {
          BigButton("Use a Different Email", systemImage: "at") { inbox = false }
          BigButton("Back to Sign In", systemImage: "chevron.backward") { dismiss() }
        }
        .tint(.actionOnTint)
        if let problem { Message(text: problem) }
      }
    }
  }

  private func create() async {
    guard !name.trimmed.isEmpty, !email.trimmed.isEmpty, !password.isEmpty else {
      problem = "Type your name, email and a password."
      return
    }
    guard password == again else {
      problem = "The two passwords don't match."
      return
    }
    (busy, problem) = (true, nil)
    defer { busy = false }
    do {
      switch try await Auth.signUp(email: email.trimmed, password: password, name: name.trimmed) {
      case .signedIn(let session): await teacher.signedIn(session)
      case .checkInbox: (inbox, waitUntil) = (true, .now.addingTimeInterval(60))
      case .exists: problem = "That email already has an account. Go back and sign in."
      }
    } catch let refused as Auth.Problem {
      problem = refused.message
    } catch {}
  }

  private func resend() async {
    do {
      try await Auth.resend(email: email.trimmed)
      (problem, waitUntil) = (nil, .now.addingTimeInterval(60))
    } catch let refused as Auth.Problem {
      problem = refused.message
    } catch {}
  }
}
