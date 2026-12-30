import Foundation
import TeacherKit

/// Signing out, leaving Demo Mode and resetting it, which send what can be sent, say what can't, and wipe this phone's
/// copy.
extension Teacher {
  /// What signing out now would lose, in words, or nil: signed out. `force` signs out anyway.
  func signOut(force: Bool = false) async -> String? {
    let teacher = userID  // the data layer signs them out itself, before it answers
    if let lost = (try? await door.signOut(force)) ?? nil, !force { return lost }
    leave(teacher)
    return nil
  }

  func leaveDemo() async {
    _ = try? await door.signOut(true)
    leave(nil)
  }

  private func leave(_ teacher: String?) {
    shelf.forget(teacher)
    unsent[teacher ?? ""] = nil
    account.signOutHere()
    reset()
    Task { await IconCount.clear() }
  }

  func resetDemo() async {
    try? await door.resetDemo()
    changed()
    await read()
  }
}
