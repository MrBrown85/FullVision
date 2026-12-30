import Foundation

/// How long the teacher whose sign-in ended by itself has been away from this phone. What they left goes once it is more
/// than 30 days, counted from the day the app first knew (docs/decisions/2026-12-30-kept-work-goes-after-30-days.md). The web's is door/keptTooLong.ts.
extension Account {
  private static let daysKept = 30
  private static let day: TimeInterval = 86_400
  /// Whose sign-in here the server has ended. Kept, so that opening the app again isn't being signed in.
  private static let ended = "teacher-ended"
  /// The day the app first knew that of them. Nothing is written about a teacher who is signed in.
  private static let awaySince = "teacher-away-since"

  /// The server has ended their sign-in. Nil: they are signed in again, or have signed out.
  func noteEnded(_ userID: String?) {
    defaults.set(userID, forKey: Self.ended)
    if userID == nil { defaults.removeObject(forKey: Self.awaySince) }
  }

  /// Asked once the app is open, and each time it is on screen again. Only once the server has said again that the sign-in
  /// is over, and the day is known. The first time, the days begin. Nothing is waited for after the last look, so what is
  /// deleted next is deleted by it.
  public func isAwayTooLong() async -> Bool {
    guard isAway, let today = await knownDay() else { return false }
    // Asked last, every time: the server may take them back, or they may have signed in again while the day was asked for.
    _ = await refresh()
    guard isAway, hasEnded else { return false }
    guard let since = defaults.object(forKey: Self.awaySince) as? Date else {
      defaults.set(today, forKey: Self.awaySince)
      return false
    }
    let calendar = Calendar.current
    let days = calendar.dateComponents(
      [.day], from: calendar.startOfDay(for: since), to: calendar.startOfDay(for: today))
    return (days.day ?? 0) > Self.daysKept
  }

  private var isAway: Bool {
    guard case .signedIn(let session) = state else { return false }
    return defaults.string(forKey: Self.ended) == session.userID
  }

  /// Now, unless the server's clock says otherwise by a day or more, or can't be asked: a phone whose clock is wrong notes
  /// nothing and deletes nothing.
  private func knownDay() async -> Date? {
    var request = URLRequest(
      url: Server.url.appending(path: "auth/v1/health"), cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 30
    )
    request.httpMethod = "HEAD"
    request.setValue(Server.key, forHTTPHeaderField: "apikey")
    let dates = DateFormatter()
    dates.locale = Locale(identifier: "en_US_POSIX")
    dates.dateFormat = "EEE, dd MMM yyyy HH:mm:ss zzz"
    guard let (_, answer) = try? await connection.data(for: request),
      let words = (answer as? HTTPURLResponse)?.value(forHTTPHeaderField: "Date"), let said = dates.date(from: words)
    else { return nil }
    let now = Date()
    return abs(said.timeIntervalSince(now)) < Self.day ? now : nil
  }
}
