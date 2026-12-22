import AuthenticationServices
import CryptoKit
import Foundation
import TeacherKit

/// Supabase Auth, asked directly (its REST API), as supabase-js asks it on the web page.
enum Auth {
  struct Problem: Error, Equatable {
    let message: String
    var code: String?
  }

  /// How Create Account ended (shared/sign-in.ts, signUpOutcome).
  enum SignedUp: Equatable {
    case signedIn(TeacherSession)
    case checkInbox
    case exists
  }

  static let noConnection = Problem(message: "FullVision couldn't be reached. Check your connection and try again.")

  static func signIn(email: String, password: String) async throws -> TeacherSession {
    try await token("password", ["email": email, "password": password])
  }

  static func refresh(_ session: TeacherSession) async throws -> TeacherSession {
    try await token("refresh_token", ["refresh_token": session.refreshToken])
  }

  static func signUp(email: String, password: String, name: String) async throws -> SignedUp {
    let body: [String: Any] = ["email": email, "password": password, "data": ["display_name": name]]
    let data = try await post("/auth/v1/signup", body)
    if let session = TeacherSession(answer: data) { return .signedIn(session) }
    let all = (try? JSONSerialization.jsonObject(with: data) as? [String: Any]) ?? [:]
    let identities = (all["identities"] ?? (all["user"] as? [String: Any])?["identities"]) as? [Any]
    return identities?.isEmpty == true ? .exists : .checkInbox
  }

  /// Forgot Password?: Supabase sends the link, which opens fullvision.ca's own reset page.
  static func recover(email: String) async throws {
    _ = try await post("/auth/v1/recover", ["email": email])
  }

  static func resend(email: String) async throws {
    _ = try await post("/auth/v1/resend", ["type": "signup", "email": email])
  }

  /// Signs this phone out at the server too; the app forgets the session either way.
  static func signOut(_ session: TeacherSession) async {
    var request = URLRequest(url: Server.url.appending(path: "/auth/v1/logout"))
    request.httpMethod = "POST"
    request.setValue(Server.key, forHTTPHeaderField: "apikey")
    request.setValue("Bearer " + session.accessToken, forHTTPHeaderField: "Authorization")
    _ = try? await URLSession.shared.data(for: request)
  }

  static func token(_ grant: String, _ body: [String: Any]) async throws -> TeacherSession {
    var parts = URLComponents(url: Server.url.appending(path: "/auth/v1/token"), resolvingAgainstBaseURL: false)!
    parts.queryItems = [URLQueryItem(name: "grant_type", value: grant)]
    let data = try await post(parts.url!, body)
    guard let session = TeacherSession(answer: data) else {
      throw Problem(message: "Sign-in didn't finish. Try again.")
    }
    return session
  }

  static func post(_ path: String, _ body: [String: Any]) async throws -> Data {
    try await post(Server.url.appending(path: path), body)
  }

  static func post(_ url: URL, _ body: [String: Any]) async throws -> Data {
    var request = URLRequest(url: url, timeoutInterval: 30)
    request.httpMethod = "POST"
    request.setValue(Server.key, forHTTPHeaderField: "apikey")
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    request.httpBody = try JSONSerialization.data(withJSONObject: body)
    guard let (data, response) = try? await URLSession.shared.data(for: request),
      let status = (response as? HTTPURLResponse)?.statusCode
    else { throw noConnection }
    guard (200..<300).contains(status) else { throw problem(data) }
    return data
  }

  /// Supabase Auth's own words for a refusal (shown as it gives them, as the web page shows them).
  static func problem(_ data: Data) -> Problem {
    let all = (try? JSONSerialization.jsonObject(with: data) as? [String: Any]) ?? [:]
    let words = (all["msg"] ?? all["message"] ?? all["error_description"] ?? all["error"]) as? String
    return Problem(message: words ?? "Something went wrong. Try again.", code: all["error_code"] as? String)
  }
}
