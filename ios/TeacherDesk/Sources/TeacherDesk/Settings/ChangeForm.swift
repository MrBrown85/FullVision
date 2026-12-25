import SwiftUI
import TeacherKit

/// One thing to change: its name, its boxes, its button, and what came of it. A problem that is one box's own is said
/// under that box, which takes the keyboard (features/settings/web/ChangeForm.tsx, forms.tsx).
struct ChangeForm: View {
  let desk: Desk
  /// An email waiting for its link to be opened.
  var waiting = ""
  @State var change: AccountChange
  @FocusState private var at: Rules.FieldName?

  var body: some View {
    SettingsPart {
      Text(change.what.title).font(.system(size: Look.textLg, weight: .semibold)).accessibilityAddTraits(.isHeader)
      if let about { about }
      if !waiting.isEmpty {
        Said(ink: Look.text, fill: Look.bg) {
          Text(
            """
            Waiting for you to open the link sent to \(Text(waiting).fontWeight(.semibold)). If \(change.email) gets \
            a link too, open both. Changing your password cancels this.
            """)
        }
      }
      ForEach(change.what.fields, id: \.self) { field in
        VStack(alignment: .leading, spacing: 5) {
          Text(name(field))
            .font(.system(size: Look.textSm, weight: .medium)).foregroundStyle(Look.text2).accessibilityHidden(true)
          box(field)
            .labelsHidden()
            .textFieldStyle(.roundedBorder)
            .controlSize(.large)
            .font(.system(size: Look.textMd))
            .focused($at, equals: field)
            .onSubmit(press)
            .accessibilityHint(problem(at: field))
          if !problem(at: field).isEmpty {
            Text(problem(at: field)).font(.system(size: Look.textSm, weight: .medium)).foregroundStyle(Look.score1Text)
          }
        }
      }
      AccountSaid(problem: problem(at: nil), news: change.said?.news ?? "")
      Button(change.isBusy ? "Saving…" : "Change \(change.what.title)", action: press)
        .buttonStyle(.borderedProminent)
        .disabled(!change.isReady)
    }
    .onChange(of: change.isUnsaved) { desk.keepUnsaved(unsaved, isKept: $1) }
    // Closing the window lets go of what was typed.
    .onDisappear {
      change.forget()
      desk.keepUnsaved(unsaved, isKept: false)
    }
    .spoken(change.said.map { $0.problem + $0.news })
  }

  private var unsaved: String { "settings|\(change.what.rawValue)" }

  private func press() {
    Task { if await !change.make(desk), let wrong = change.said?.at { at = wrong } }
  }

  private func problem(at field: Rules.FieldName?) -> String {
    change.said.flatMap { $0.at == field ? $0.problem : nil } ?? ""
  }

  private var about: Text? {
    switch change.what {
    case .name: nil
    case .email:
      Text(
        """
        You sign in with \(Text(change.email).fontWeight(.semibold)). We’ll email a link to the new address, \
        and nothing changes until you open it.
        """)
    case .password: Text("Changing it signs out your other devices.")
    }
  }

  private func name(_ field: Rules.FieldName) -> String {
    switch field {
    case .name: "Display Name"
    case .email: "New Email"
    case .current: "Current Password"
    case .next: "New Password"
    case .again: "Confirm New Password"
    }
  }

  @ViewBuilder private func box(_ field: Rules.FieldName) -> some View {
    let text = $change.typed[dynamicMember: field.typed]
    switch field {
    case .name: TextField(name(field), text: text, prompt: Text("Ms. Brown")).textContentType(.name)
    case .email: TextField(name(field), text: text, prompt: Text("you@school.ca")).textContentType(.emailAddress)
    case .current: SecureField(name(field), text: text, prompt: Text("Current password")).textContentType(.password)
    case .next:
      SecureField(name(field), text: text, prompt: Text("At least 6 characters")).textContentType(.newPassword)
    case .again:
      SecureField(name(field), text: text, prompt: Text("Confirm new password")).textContentType(.newPassword)
    }
  }
}

/// A card of the Settings window (Settings.module.css).
struct SettingsPart<Inside: View>: View {
  @ViewBuilder let inside: Inside

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) { inside }
      .font(.system(size: Look.textBase))
      .fixedSize(horizontal: false, vertical: true)
      .padding(Look.space5)
      .frame(maxWidth: .infinity, alignment: .leading)
      .modifier(Paper())
  }
}

/// What went wrong or right, unless a box says it.
struct AccountSaid: View {
  let problem: String
  let news: String

  var body: some View {
    if !problem.isEmpty { Said(ink: Look.score1Text, fill: Look.score1Bg) { Text(problem) } }
    if !news.isEmpty { Said(ink: Look.score3Text, fill: Look.score3Bg) { Text(news) } }
  }
}

private struct Said<Words: View>: View {
  let ink: Color
  let fill: Color
  @ViewBuilder let words: Words

  var body: some View {
    words
      .fontWeight(.medium)
      .foregroundStyle(ink)
      .padding(.horizontal, Look.space3)
      .padding(.vertical, Look.space2)
      .frame(maxWidth: .infinity, alignment: .leading)
      .background(fill, in: .rect(cornerRadius: Look.radius))
  }
}
