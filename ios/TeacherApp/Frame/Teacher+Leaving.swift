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

  /// Sets the account to be deleted and signs out of this phone, or says what would be lost (`force` goes on anyway) or
  /// why it was not done.
  func deleteAccount(force: Bool = false) async -> (lost: String?, problem: String?) {
    let teacher = userID  // the data layer signs them out itself, before it answers
    await saveAllTyped()
    do {
      let done = try await door.deleteAccount(force)
      if done.lost == nil, done.problem == nil { leave(teacher) }
      return (done.lost, done.problem)
    } catch {
      return (
        nil, "Something went wrong, so your account may not be deleted. Try again in a few minutes."
      )
    }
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
