import Foundation
import TeacherKit

/// Restore Account: after signing in, an account set to be deleted asks whether to restore it.
extension Teacher {
  /// The day the signed-in account will be deleted, as the web writes it, or nil when it isn't set to be.
  func deletionDay() async -> String? {
    try? await engine.start()
    return (try? await door.readDeletionDay()) ?? nil
  }

  /// Restore: the account is kept and the app opens, or why not. It never opens classes that go that night.
  func restoreAccount() async -> Restoring {
    do {
      if let tooLate = try await door.restoreAccount() { return .tooLate(tooLate) }
    } catch {
      return .failed("FullVision’s server didn’t answer. Check your internet, then try again.")
    }
    await open()
    return .done
  }

  enum Restoring: Equatable { case done, failed(String), tooLate(String) }
}
