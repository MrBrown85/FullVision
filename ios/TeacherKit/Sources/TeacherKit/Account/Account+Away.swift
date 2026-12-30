import Foundation

/// Whether this phone knows what day it is. What a teacher left on it goes by the day (door/keptTooLong.ts;
/// docs/decisions/2026-12-30-kept-work-goes-after-30-days.md).
extension Account {
  /// Whether the server's clock says the same as the phone's, to within a day. A phone whose clock is wrong, or with no
  /// internet, notes nothing and deletes nothing.
  public func isClockRight() async -> Bool {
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
    else { return false }
    return abs(said.timeIntervalSinceNow) < 86_400
  }
}
