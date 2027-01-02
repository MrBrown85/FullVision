import CryptoKit
import Foundation

/// Sign in with Apple: the iPhone's own sheet gives the app a token, which Supabase Auth trades for a session.
extension Auth {
  /// Who came back from Apple's sheet. Nothing is kept on the phone, and no account is made, by finding out.
  public enum FromApple: Equatable, Sendable {
    case hasAccount(TeacherSession)
    /// No account to open: they are asked before one is made, as they may have one under another email.
    case hasNone(TeacherSession)
  }

  /// A word used once. Apple's token carries its hash, so the token is good for this sign-in and no other.
  public static func nonce() -> String { randomVerifier() }
  public static func hashed(_ nonce: String) -> String {
    SHA256.hash(data: Data(nonce.utf8)).map { String(format: "%02x", $0) }.joined()
  }

  /// `code`: what Apple gives with the token, good for five minutes.
  public func apple(token: String, nonce: String, code: String?) async throws(Problem) -> FromApple {
    let session = try await self.token("id_token", ["provider": "apple", "id_token": token, "nonce": nonce])
    if let code { Task { await keep(code, session) } }
    return try await hasAccount(session) ? .hasAccount(session) : .hasNone(session)
  }

  /// Apple wants back what the code is traded for when the account goes, so it no longer lists FullVision for them
  /// (supabase/functions/apple-sign-in). Signing in goes on without it.
  private func keep(_ code: String, _ session: TeacherSession) async {
    let url = Server.url.appending(path: "/functions/v1/apple-sign-in")
      .appending(queryItems: [URLQueryItem(name: "forceFunctionRegion", value: "ca-central-1")])
    _ = try? await ask("POST", url, ["code": code], token: session.accessToken)
  }

  /// Create a New Account: the sign-in with their name on it, ready to open FullVision with.
  public func named(_ session: TeacherSession, _ name: String) async throws(Problem) -> TeacherSession {
    var named = session
    named.take(try await change(session, ["data": ["display_name": name]]))
    return named
  }

  /// I Already Have One: the sign-in from Apple ends.
  public func leave(_ session: TeacherSession) async { await signOut(session) }

  /// As the web page asks (data-api/session.ts, hasAccount): for the news of their own place, which only an account has.
  private func hasAccount(_ session: TeacherSession) async throws(Problem) -> Bool {
    let asks: [String: Any] = [
      "p_device": UUID().uuidString.lowercased(), "p_class": session.userID, "p_since": NSNull(), "p_changes": [Any](),
    ]
    do {
      _ = try await ask("POST", Server.url.appending(path: "/rest/v1/rpc/exchange"), asks, token: session.accessToken)
      return true
    } catch {
      guard error.message == "not your class" else { throw error }
      return false
    }
  }
}
