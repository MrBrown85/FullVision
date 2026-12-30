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

  /// The server ended the sign-in, so Sign In comes up, as on the phone page. The classes go from this phone. What waits to
  /// be sent stays, with what was still in a box, for this teacher's next sign-in and nobody else's.
  func signInEnded() async {
    let (left, teacher) = (engine!, userID)
    for save in saveTyped.values { await save() }
    // Signed out meanwhile, or the server took them back.
    guard engine === left, teacher != nil, userID == teacher, account.hasEnded else { return }
    shelf.hideCourses()
    account.signOutHere()
    reset()
    closing = Task {
      _ = try? await left.call("dispatchEvent(new Event('pagehide'))")
      try? await Door(left).forgetClasses()
      await left.stop()
      await IconCount.clear()
    }
  }

  func resetDemo() async {
    try? await door.resetDemo()
    changed()
    await read()
  }
}
