import Foundation
import TeacherKit

/// Signing out, leaving Demo Mode and resetting it, which send what can be sent, say what can't, and wipe this phone's
/// copy.
extension Teacher {
  /// What signing out now would lose, in words, or nil: signed out. `force` signs out anyway.
  func signOut(force: Bool = false) async -> String? {
    if let lost = (try? await door.signOut(force)) ?? nil, !force { return lost }
    account.signOutHere()
    reset()
    return nil
  }

  func leaveDemo() async {
    _ = try? await door.signOut(true)
    account.signOutHere()
    reset()
  }

  func resetDemo() async {
    try? await door.resetDemo()
    changed()
    await read()
  }
}
