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
    account.signOutHere()
    reset()
  }

  func resetDemo() async {
    try? await door.resetDemo()
    changed()
    await read()
  }
}
