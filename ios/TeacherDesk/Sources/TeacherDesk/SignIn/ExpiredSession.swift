import SwiftUI
import TeacherKit

/// The session ran out while a note was half typed: the password is asked for over the page, with the note still behind
/// it, and Not now goes to the sign-in screen with Copy Draft (app/SessionExpired.tsx).
@MainActor @Observable
final class ExpiredSession: Identifiable {
  let email: String
  /// The note is in a sheet of its own, which only a sheet of its can go over.
  let isOverSheet: Bool
  private let note: Observing
  var password = ""
  private(set) var problem = ""
  private(set) var isBusy = false

  init(email: String, note: Observing) {
    (self.email, self.note, isOverSheet) = (email, note, !note.staysOpen)
  }

  /// The same teacher again, so the page stays as it is and what waits on this Mac is sent.
  func signIn(_ desk: Desk) async {
    guard !isBusy, !password.isEmpty else { return }
    (isBusy, problem) = (true, "")
    let why = await desk.account.signInAgain(password: password)
    isBusy = false
    if let why { return problem = why.message }
    desk.expired = nil
    await desk.tellRefreshed()
    desk.isRestored = true
  }

  func leave(_ desk: Desk) async {
    guard !isBusy else { return }
    desk.expired = nil
    await desk.goOut(leaving: note.draft.text)
  }
}

/// Asks for the password, on the window or on the sheet the note is in.
struct AsksPassword: ViewModifier {
  let isOverSheet: Bool
  @Environment(Desk.self) private var desk

  func body(content: Content) -> some View {
    let isAsking = Binding {
      desk.expired?.isOverSheet == isOverSheet
    } set: { _ in
      // Only an answer closes it.
    }
    content
      .sheet(isPresented: isAsking) {
        if let expired = desk.expired { PasswordAsked(expired: expired, desk: desk).interactiveDismissDisabled() }
      }
      .overlay(alignment: .bottom) {
        if desk.isRestored, !isOverSheet {
          UndoMessage(words: "Session restored.", undo: nil).task {
            try? await Task.sleep(for: .seconds(6))
            desk.isRestored = false
          }
        }
      }
      .spoken(desk.isRestored && !isOverSheet ? "Session restored." : nil)
  }
}

private struct PasswordAsked: View {
  @Bindable var expired: ExpiredSession
  let desk: Desk
  @FocusState private var isAtPassword: Bool

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      Text("Session Expired").font(.system(size: Look.textXl, weight: .bold)).accessibilityAddTraits(.isHeader)
      Text("Enter your password to keep working without losing this draft.")
      // The draft is this teacher's, so it is only to read.
      LabeledContent("Email", value: expired.email)
      SecureField("Password", text: $expired.password, prompt: Text("Current password"))
        .textContentType(.password)
        .textFieldStyle(.roundedBorder)
        .focused($isAtPassword)
        .accessibilityLabel("Password")
        .accessibilityHint(expired.problem)
      if !expired.problem.isEmpty { Text(expired.problem).font(.callout).foregroundStyle(Look.danger) }
      Hint("Your draft stays on screen while you reconnect.")
      HStack {
        Spacer()
        Button("Not now", role: .cancel) { Task { await expired.leave(desk) } }.keyboardShortcut(.cancelAction)
        Button("Continue") { Task { await expired.signIn(desk) } }
          .keyboardShortcut(.defaultAction)
          .disabled(expired.password.isEmpty)
      }
      .disabled(expired.isBusy)
    }
    .font(.system(size: Look.textBase))
    .padding(Look.space5)
    .frame(width: 440)
    .onAppear { isAtPassword = true }
    .spoken(expired.problem)
  }
}

/// On the sign-in screen, after Not now.
struct CopyDraft: View {
  let steps: SignInSteps
  @State private var isCopied = false

  var body: some View {
    Group {
      if let draft = steps.draft {
        UndoMessage(
          words: "Session expired. Copy your draft before it is lost.",
          undo: {
            if Clipboard.put(draft) { (steps.draft, isCopied) = (nil, true) }
          }, button: "Copy Draft")
      } else if isCopied {
        UndoMessage(words: "Draft copied to clipboard.", undo: nil).task {
          try? await Task.sleep(for: .seconds(6))
          isCopied = false
        }
      }
    }
    .spoken(isCopied ? "Draft copied to clipboard." : nil)
  }
}
