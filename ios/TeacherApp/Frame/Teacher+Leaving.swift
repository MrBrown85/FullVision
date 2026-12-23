import Foundation

/// Signing out, leaving Demo Mode and resetting it: the web's own (shared/supabase.ts, signOut; leaveDemoMode;
/// resetDemoData), which send what can be sent, say what can't, and wipe this phone's copy.
extension Teacher {
  /// Changes not yet sent, if any, before signing out (nil: signed out). `force` signs out anyway.
  func signOut(force: Bool = false) async -> Int? {
    let answer = try? await engine.value(Unsent.self, "signOut({ force: \(force) })")
    if let unsent = answer?.unsent, unsent > 0, !force { return unsent }
    await left()
    return nil
  }

  func leaveDemo() async {
    _ = try? await engine.call("leaveDemoMode('/login.html', { force: true })")
    await left()
  }

  /// The data layer has deleted what goes. Nothing still on its way may be written after, or stay to be read in the files.
  private func left() async {
    account.signOutHere()
    await engine.stop()
    store.scrub()
    reset()
  }

  func resetDemo() async {
    _ = try? await engine.call("resetDemoData()")
    await open()
  }

  private struct Unsent: Decodable { let unsent: Int? }
}
