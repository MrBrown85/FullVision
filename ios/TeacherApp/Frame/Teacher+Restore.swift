import Foundation

/// Restore Account (shared/sign-in.ts, promptRestoreAccount): after signing in, an account set to be deleted asks
/// whether to restore it. The server is asked through the data layer's own client, as the web page asks it.
extension Teacher {
  /// The day the signed-in account will be deleted, written as the web page writes it, or nil when it isn't set to be.
  func deletionDay() async -> String? {
    try? await engine.start()
    guard
      let asked = try? await engine.value(
        String.self,
        """
        (async () => {
          const s = (await getSupabase().auth.getSession()).data.session;
          const u = s && s.user;
          const r = await getSupabase().rpc('bootstrap_teacher', {
            p_email: (u && u.email) || '',
            p_display_name: (u && u.user_metadata && u.user_metadata.display_name) || null,
          });
          if (r.error) throw r.error;
          return r.data && r.data.deleted_at ? String(r.data.deleted_at) : null;
        })()
        """)
    else { return nil }
    return Self.deletionDay(asked)
  }

  /// Thirty days after the teacher asked, as shared/sign-in.ts (formatDeletionDeadline) writes it: December 19, 2026.
  static func deletionDay(_ asked: String) -> String {
    let parse = ISO8601DateFormatter()
    parse.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    guard let day = parse.date(from: asked) ?? ISO8601DateFormatter().date(from: asked) else {
      return "30 days from now"
    }
    return day.addingTimeInterval(30 * 24 * 60 * 60)
      .formatted(Date.FormatStyle(date: .long, time: .omitted, locale: Locale(identifier: "en_CA")))
  }

  /// Restore: the account is kept and the app opens.
  func restoreAccount() async {
    _ = try? await engine.call("getSupabase().rpc('restore_teacher', {})")
    await open()
  }
}
