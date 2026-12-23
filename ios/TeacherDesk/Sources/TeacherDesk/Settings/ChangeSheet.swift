import SwiftUI
import TeacherKit

/// One change's fields and its button. What was wrong is said under its own field, which takes the keyboard.
struct ChangeSheet: View {
  @Bindable var change: AccountChange
  let desk: Desk
  let onDone: () -> Void
  @Environment(\.dismiss) private var dismiss
  @FocusState private var at: Rules.FieldName?

  var body: some View {
    VStack(spacing: 0) {
      Form {
        Section {
          ForEach(change.what.fields, id: \.self) { field in
            VStack(alignment: .leading, spacing: Look.space1) {
              box(field).focused($at, equals: field).accessibilityHint(problem(at: field))
              problemShown(at: field)
            }
          }
        } header: {
          Text("Change \(change.what.title)")
          if let about { Text(about) }
        } footer: {
          problemShown(at: nil)
        }
      }
      .formStyle(.grouped)
      .fixedSize(horizontal: false, vertical: true)
      HStack {
        Spacer()
        Button(Shared.cancel, role: .cancel) { dismiss() }.keyboardShortcut(.cancelAction)
        Button(change.isBusy ? "Saving…" : "Change \(change.what.title)") { Task { await make() } }
          .keyboardShortcut(.defaultAction)
          .disabled(!change.isReady)
      }
      .padding([.horizontal, .bottom], Look.space5)
    }
    .frame(width: 440)
    .onAppear { at = change.what.fields.first }
    .spoken(change.said.map { $0.problem + $0.news })
  }

  private func make() async {
    if await change.make(desk) {
      onDone()
      dismiss()
    } else if let wrong = change.said?.at {
      at = wrong
    }
  }

  private func problem(at field: Rules.FieldName?) -> String {
    change.said.flatMap { $0.at == field ? $0.problem : nil } ?? ""
  }

  @ViewBuilder private func problemShown(at field: Rules.FieldName?) -> some View {
    let words = problem(at: field)
    if !words.isEmpty { Text(words).font(.callout).foregroundStyle(Look.danger) }
  }

  private var about: String? {
    switch change.what {
    case .name: nil
    case .email:
      "You sign in with \(change.email). We’ll email a link to the new address, and nothing changes until you open it."
    case .password: "Changing it signs out your other devices."
    }
  }

  /// Plainly not something typed, by day or by night.
  private func hint(_ words: String) -> Text { Text(words).foregroundStyle(Look.text3) }

  @ViewBuilder private func box(_ field: Rules.FieldName) -> some View {
    let text = $change.typed[dynamicMember: field.typed]
    switch field {
    case .name: TextField("Display Name", text: text, prompt: hint("Ms. Brown")).textContentType(.name)
    case .email: TextField("New Email", text: text, prompt: hint("you@school.ca")).textContentType(.emailAddress)
    case .current: SecureField("Current Password", text: text).textContentType(.password)
    case .next:
      SecureField("New Password", text: text, prompt: hint("At least 6 characters")).textContentType(.newPassword)
    case .again: SecureField("Confirm New Password", text: text).textContentType(.newPassword)
    }
  }
}
