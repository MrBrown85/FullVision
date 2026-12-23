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
  private(set) var said: Rules.Said?
  private(set) var isBusy = false

  init(_ what: Rules.Changing, for account: Door.Account?) {
    self.what = what
    email = account?.email ?? ""
    typed = Rules.Typed(name: what == .name ? account?.name ?? "" : "", email: "", current: "", next: "", again: "")
  }

  var isReady: Bool { !isBusy && what.fields.allSatisfy { !typed[keyPath: $0.typed].isEmpty } }

  /// Answers whether it was made.
  func make(_ desk: Desk) async -> Bool {
    guard isReady else { return false }
    said = nil
    isBusy = true
    defer { isBusy = false }
    said = try? await desk.door.rules.changeTyped(what, typed: typed, now: email)
    return said?.problem.isEmpty == true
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
