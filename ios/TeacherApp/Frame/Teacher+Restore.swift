import Foundation
import TeacherKit

/// Restore Account: after signing in, an account set to be deleted asks whether to restore it.
extension Teacher {
  /// The day the signed-in account will be deleted, as the web writes it, or nil when it isn't set to be.
  func deletionDay() async -> String? {
    try? await engine.start()
    return (try? await door.readDeletionDay()) ?? nil
  }

  /// Restore: the account is kept and the app opens.
  func restoreAccount() async {
    try? await door.restoreAccount()
    await open()
  }
}
