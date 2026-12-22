import Foundation

/// A signed-in teacher, as Supabase Auth gives one: kept in the Keychain on this device only.
public struct TeacherSession: Codable, Sendable, Equatable {
  var accessToken: String
  var refreshToken: String
  var expiresAt: Date
  public var userID: String
  public var email: String
  public var displayName: String?

  /// Runs out within a minute: refresh before the next request.
  var isEnding: Bool { expiresAt.timeIntervalSinceNow < 60 }
  var isOver: Bool { expiresAt.timeIntervalSinceNow < 0 }

  /// What the data layer reads (scripts/teacher-pack/host.mjs, session): the token, when it runs out and who it is.
  var json: String {
    let user: [String: Any] = [
      "id": userID, "email": email, "user_metadata": ["display_name": displayName ?? ""],
    ]
    let all: [String: Any] = [
      "access_token": accessToken, "expires_at": Int(expiresAt.timeIntervalSince1970), "user": user,
    ]
    let data = (try? JSONSerialization.data(withJSONObject: all)) ?? Data()
    return String(bytes: data, encoding: .utf8) ?? "{}"
  }

  /// Supabase Auth's token answer: { access_token, refresh_token, expires_in, user: { id, email, user_metadata } }.
  init?(answer data: Data, now: Date = Date()) {
    guard let all = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
      let access = all["access_token"] as? String, let refresh = all["refresh_token"] as? String,
      let user = all["user"] as? [String: Any], let id = user["id"] as? String
    else { return nil }
    let seconds = (all["expires_in"] as? Double) ?? 3600
    let meta = user["user_metadata"] as? [String: Any]
    self.init(
      accessToken: access, refreshToken: refresh, expiresAt: now.addingTimeInterval(seconds), userID: id,
      email: (user["email"] as? String) ?? "",
      displayName: (meta?["display_name"] ?? meta?["full_name"] ?? meta?["name"]) as? String)
  }

  init(
    accessToken: String, refreshToken: String, expiresAt: Date, userID: String, email: String, displayName: String?
  ) {
    self.accessToken = accessToken
    self.refreshToken = refreshToken
    self.expiresAt = expiresAt
    self.userID = userID
    self.email = email
    self.displayName = displayName
  }
}
