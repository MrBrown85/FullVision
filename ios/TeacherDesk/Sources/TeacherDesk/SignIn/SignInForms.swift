import SwiftUI
import TeacherKit

struct SignInForm: View {
  @Bindable var steps: SignInSteps
  @State private var password = ""
  @FocusState private var isAtPassword: Bool
  @FocusState private var isAtEmail: Bool

  var body: some View {
    VStack(spacing: 14) {
      Typed("Email", hint: steps.email.isEmpty ? "you@school.ca" : nil) {
        TextField("Email", text: $steps.email, prompt: Text(verbatim: ""))
          .textContentType(.username)
          .focused($isAtEmail)
      }
      Typed("Password", hint: password.isEmpty ? "Password" : nil) {
        SecureField("Password", text: $password, prompt: Text(verbatim: ""))
          .textContentType(.password)
          .focused($isAtPassword)
      }
      Button(steps.isBusy ? "Signing in…" : "Sign In", action: signIn)
        .buttonStyle(.wide(Look.onFill, on: Look.activeFill))
        .disabled(!steps.canSignIn(password))
        .padding(.top, 6)
      Button("Forgot password?") { Task { await steps.sendResetLink() } }.buttonStyle(.words)
    }
    .onSubmit(signIn)
    .onAppear { if steps.email.isEmpty { isAtEmail = true } else { isAtPassword = true } }
  }

  private func signIn() { Task { await steps.signIn(password) } }
}

struct SignUpForm: View {
  @Bindable var steps: SignInSteps
  @State private var password = ""
  @State private var again = ""
  @FocusState private var isAtName: Bool

  var body: some View {
    VStack(spacing: 14) {
      Typed("Display Name", hint: steps.name.isEmpty ? "Ms. Brown" : nil) {
        TextField("Display Name", text: $steps.name, prompt: Text(verbatim: "")).textContentType(.name).focused(
          $isAtName)
      }
      Typed("Email", hint: steps.email.isEmpty ? "you@school.ca" : nil) {
        TextField("Email", text: $steps.email, prompt: Text(verbatim: "")).textContentType(.username)
      }
      Typed("Password", hint: password.isEmpty ? "At least \(SignInSteps.shortest) characters" : nil) {
        SecureField("Password", text: $password, prompt: Text(verbatim: ""))
          .textContentType(.newPassword)
      }
      Typed("Confirm Password", hint: again.isEmpty ? "Confirm password" : nil) {
        SecureField("Confirm Password", text: $again, prompt: Text(verbatim: "")).textContentType(.newPassword)
      }
      Button(steps.isBusy ? "Creating account…" : "Create Account", action: create)
        .buttonStyle(.wide(Look.onFill, on: Look.activeFill))
        .disabled(!steps.canCreate(password, again))
        .padding(.top, 6)
    }
    .onSubmit(create)
    .onAppear { isAtName = true }
  }

  private func create() { Task { await steps.createAccount(password, again) } }
}

/// Check Your Inbox: after Create Account, or a sign-in refused because the address isn't confirmed yet.
struct Inbox: View {
  let steps: SignInSteps

  var body: some View {
    VStack(spacing: Look.space3) {
      Image(systemName: "envelope")
        .font(.system(size: 24))
        .foregroundStyle(Look.active)
        .frame(width: 56, height: 56)
        .background(Look.activeLight, in: .circle)
        .accessibilityHidden(true)
      Text("Check Your Inbox").font(.system(size: Look.textLg, weight: .semibold)).accessibilityAddTraits(.isHeader)
      Text("We sent a link to \(Text(steps.email).bold()). Open it on any device, then come back here and sign in.")
        .font(.system(size: Look.textBase))
      Text("Nothing after a minute? Check your spam folder or send it again.")
        .font(.system(size: Look.textSm))
        .foregroundStyle(Look.text2)
      TimelineView(.periodic(from: .now, by: 1)) { now in
        let left = Int(steps.resendAt.timeIntervalSince(now.date).rounded(.up))
        Button(steps.isBusy ? "Sending…" : left > 0 ? "Resend Email (\(left))" : "Resend Email") {
          Task { await steps.resend() }
        }
        .buttonStyle(.wide())
        .monospacedDigit()
        .disabled(left > 0 || steps.isBusy)
      }
      HStack(spacing: 20) {
        Button("Use a Different Email") { steps.show(.signUp) }
        Button("Back to Sign In") { steps.show(.signIn) }
      }
      .buttonStyle(.words)
    }
    .multilineTextAlignment(.center)
  }
}

/// A field under its name.
private struct Typed<Content: View>: View {
  let name: String
  /// What the field shows until it is typed in.
  let hint: String?
  @ViewBuilder let field: Content
  @FocusState private var isTypedIn: Bool

  init(_ name: String, hint: String?, @ViewBuilder field: () -> Content) {
    self.name = name
    self.hint = hint
    self.field = field()
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      Text(name).font(.system(size: Look.textSm, weight: .medium)).accessibilityHidden(true)
      field
        .textFieldStyle(.plain)
        .font(.system(size: Look.textMd))
        .focused($isTypedIn)
        .background(alignment: .leading) {
          if let hint {
            Text(hint).font(.system(size: Look.textMd)).foregroundStyle(Look.text3).accessibilityHidden(true)
          }
        }
        .padding(.horizontal, 14)
        .frame(height: 40)
        .background(Look.surface, in: .rect(cornerRadius: 10))
        .overlay {
          RoundedRectangle(cornerRadius: 10)
            .strokeBorder(isTypedIn ? Look.active : Look.border, lineWidth: isTypedIn ? 2 : 1)
        }
        .contentShape(.rect)
        .onTapGesture { isTypedIn = true }
    }
  }
}
