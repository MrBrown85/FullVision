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

  /// What a sign-in that ended by itself left on this phone goes once its teacher has been away more than 30 days: all that
  /// Sign Out takes, and Sign In is up (docs/decisions/2026-12-30-kept-work-goes-after-30-days.md).
  func letOldWorkGo() async {
    let opened = engine
    guard await account.isAwayTooLong() else { return }
    do { _ = try await door.signOut(true) } catch { return }  // nothing is half gone: the next opening tries again
    guard engine === opened else { return }  // they signed out themselves meanwhile, and may be in again
    if account.hasEnded { account.signOutHere() }  // a sign-in made meanwhile stays, and opens the app anew
    reset()
    if phase == .opening { await open() }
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
