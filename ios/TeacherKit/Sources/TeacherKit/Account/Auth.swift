import Foundation

/// Supabase Auth, asked directly (its REST API), as supabase-js asks it on the web page.
public struct Auth: Sendable {
  public struct Problem: Error, Equatable {
    public let message: String
    public var code: String?
    /// The server's own answer, not the network's, nor one that says to try later (shared/supabase.ts,
    /// _isPassingAuthError).
    var isRefusal = false

    /// As supabase-js gives it, which tells no answer from a no by the name.
    var json: String {
      let name = self == noConnection ? "AuthRetryableFetchError" : "AuthApiError"
      let data = try? JSONEncoder().encode(["name": name, "code": code ?? ""])
      return data.flatMap { String(bytes: $0, encoding: .utf8) } ?? "{}"
    }
  }

  /// How Create Account ended (shared/sign-in.ts, signUpOutcome).
  public enum SignedUp: Equatable, Sendable {
    case signedIn(TeacherSession)
    case checkInbox
    case exists
  }

  static let noConnection = Problem(message: "FullVision couldn't be reached. Check your connection and try again.")

  let server: URLSession

  public func signIn(email: String, password: String) async throws(Problem) -> TeacherSession {
    try await token("password", ["email": email, "password": password])
  }

  func refresh(_ session: TeacherSession) async throws(Problem) -> TeacherSession {
    try await token("refresh_token", ["refresh_token": session.refreshToken])
  }

  public func signUp(email: String, password: String, name: String) async throws(Problem) -> SignedUp {
    let body: [String: Any] = ["email": email, "password": password, "data": ["display_name": name]]
    let data = try await post("signup", back: "confirmed", body)
    if let session = TeacherSession(answer: data) { return .signedIn(session) }
    let all = (try? JSONSerialization.jsonObject(with: data) as? [String: Any]) ?? [:]
    let identities = (all["identities"] ?? (all["user"] as? [String: Any])?["identities"]) as? [Any]
    return identities?.isEmpty == true ? .exists : .checkInbox
  }

  /// Forgot Password?: Supabase sends the link, which opens fullvision.ca's own reset page.
  public func recover(email: String) async throws(Problem) {
    _ = try await post("recover", back: "reset", ["email": email])
  }

  public func resend(email: String) async throws(Problem) {
    _ = try await post("resend", back: "confirmed", ["type": "signup", "email": email])
  }

  /// Changes the teacher's name, email or password, and answers with who they now are.
  func change(_ session: TeacherSession, _ change: [String: Any]) async throws(Problem) -> [String: Any] {
    let data = try await ask("PUT", Self.address("user", back: "confirmed"), change, token: session.accessToken)
    guard let user = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { throw Self.noConnection }
    return user
  }

  /// Signs this device out at the server too; the app forgets the session either way.
  func signOut(_ session: TeacherSession) async {
    var request = URLRequest(url: Self.address("logout", ["scope": "local"]))
    request.httpMethod = "POST"
    request.setValue(Server.key, forHTTPHeaderField: "apikey")
    request.setValue("Bearer " + session.accessToken, forHTTPHeaderField: "Authorization")
    _ = try? await server.data(for: request)
  }

  func token(_ grant: String, _ body: [String: Any]) async throws(Problem) -> TeacherSession {
    let data = try await ask("POST", Self.address("token", ["grant_type": grant]), body)
    guard let session = TeacherSession(answer: data) else {
      throw Problem(message: "Sign-in didn't finish. Try again.")
    }
    return session
  }

  private func post(_ step: String, back: String, _ body: [String: Any]) async throws(Problem) -> Data {
    try await ask("POST", Self.address(step, back: back), body)
  }

  private func ask(_ method: String, _ url: URL, _ body: [String: Any], token: String? = nil) async throws(Problem)
    -> Data
  {
    var request = URLRequest(url: url, timeoutInterval: 30)
    request.httpMethod = method
    request.setValue(Server.key, forHTTPHeaderField: "apikey")
    if let token { request.setValue("Bearer " + token, forHTTPHeaderField: "Authorization") }
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    request.httpBody = try? JSONSerialization.data(withJSONObject: body)
    guard let (data, response) = try? await server.data(for: request),
      let status = (response as? HTTPURLResponse)?.statusCode
    else { throw Self.noConnection }
    guard (200..<300).contains(status) else { throw Self.problem(data, status: status) }
    return data
  }

  /// `back`: the page an email's link opens, as the web page asks for it (shared/supabase.ts).
  private static func address(_ step: String, back: String) -> URL {
    address(step, ["redirect_to": "https://fullvision.ca/login.html?\(back)=1"])
  }

  static func address(_ step: String, _ asks: [String: String]) -> URL {
    Server.url.appending(path: "/auth/v1/" + step)
      .appending(queryItems: asks.sorted { $0.key < $1.key }.map { URLQueryItem(name: $0.key, value: $0.value) })
  }

  /// Supabase Auth's own words for a refusal (shown as it gives them, as the web page shows them).
  static func problem(_ data: Data, status: Int) -> Problem {
    let all = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
    let words = (all?["msg"] ?? all?["message"] ?? all?["error_description"] ?? all?["error"]) as? String
    // A page that isn't Supabase's, as a school's filter gives, says nothing about the session.
    let isRefusal = all != nil && status < 500 && status != 429
    return Problem(
      message: words ?? "Something went wrong. Try again.", code: all?["error_code"] as? String, isRefusal: isRefusal)
  }
}
