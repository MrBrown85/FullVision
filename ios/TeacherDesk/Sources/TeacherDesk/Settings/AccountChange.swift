import Observation
import TeacherKit

/// One change to the teacher's account: what is typed, and what came of it. Every check and word is the web's own
/// (features/settings/model/changes.ts).
@MainActor @Observable
final class AccountChange: Identifiable {
  let what: Rules.Changing
  /// The email the teacher signs in with now.
  let email: String
  var typed: Rules.Typed
  /// The name as it was last saved.
  private var name: String
  private(set) var said: Rules.Said?
  private(set) var isBusy = false

  init(_ what: Rules.Changing, for account: Door.Account?) {
    self.what = what
    email = account?.email ?? ""
    name = account?.name ?? ""
    typed = Rules.Typed(name: what == .name ? account?.name ?? "" : "", email: "", current: "", next: "", again: "")
  }

  var isReady: Bool { !isBusy && what.fields.allSatisfy { !typed[keyPath: $0.typed].isEmpty } }

  /// Answers whether it was made.
  func make(_ desk: Desk) async -> Bool {
    guard isReady else { return false }
    said = nil
    isBusy = true
    defer { isBusy = false }
    let said = try? await desk.door.rules.changeTyped(what, typed: typed, now: email)
    self.said = said
    guard said?.problem.isEmpty == true else { return false }
    // The name stays in its box. The others are done with.
    if what == .name { name = typed.name.trimmingCharacters(in: .whitespacesAndNewlines) } else { forget() }
    return true
  }

  /// As the form opens.
  func forget() {
    typed = Rules.Typed(name: what == .name ? name : "", email: "", current: "", next: "", again: "")
  }

  /// Something is typed and not sent. The current password alone doesn't count: a password manager fills that in.
  var isUnsaved: Bool {
    switch what {
    case .name: typed.name.trimmingCharacters(in: .whitespacesAndNewlines) != name
    case .email: !typed.email.isEmpty
    case .password: !(typed.next + typed.again).isEmpty
    }
  }
}

extension Rules.Changing {
  var title: String { rawValue.capitalized }

  var fields: [Rules.FieldName] {
    switch self {
    case .name: [.name]
    case .email: [.email, .current]
    case .password: [.current, .next, .again]
    }
  }
}

extension Rules.FieldName {
  var typed: WritableKeyPath<Rules.Typed, String> {
    switch self {
    case .name: \.name
    case .email: \.email
    case .current: \.current
    case .next: \.next
    case .again: \.again
    }
  }
}
