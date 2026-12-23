import AuthenticationServices
import CryptoKit
import Foundation

/// Continue with Google: Supabase Auth's Google sign-in in Apple's web sign-in sheet, with a one-time code the app
/// trades for a session (PKCE), so no token passes through the address bar.
extension Auth {
  static let returnScheme = "ca.fullvision.teacher"
  static let returnURL = returnScheme + "://sign-in"

  @MainActor
  public func google(from anchor: ASPresentationAnchor) async throws -> TeacherSession {
    try await google { try await Self.sheet($0, anchor: anchor) }
  }

  /// `sheet` opens Google's page, and answers with the address it came back to.
  @MainActor
  func google(in sheet: @MainActor (URL) async throws -> URL) async throws -> TeacherSession {
    let verifier = Self.randomVerifier()
    let challenge = Data(SHA256.hash(data: Data(verifier.utf8))).base64URL
    let asks = [
      "provider": "google", "redirect_to": Self.returnURL, "code_challenge": challenge, "code_challenge_method": "s256",
    ]
    let back = try await sheet(Self.address("authorize", asks))
    let query = URLComponents(url: back, resolvingAgainstBaseURL: false)?.queryItems ?? []
    guard let code = query.first(where: { $0.name == "code" })?.value else {
      let words = query.first(where: { $0.name == "error_description" })?.value
      throw Problem(message: words ?? "Google sign-in didn't finish. Try again.")
    }
    return try await token("pkce", ["auth_code": code, "code_verifier": verifier])
  }

  /// The sheet and its anchor, kept alive until the sheet answers.
  @MainActor private static var running: (ASWebAuthenticationSession, AnchorGiver)?

  @MainActor
  private static func sheet(_ url: URL, anchor: ASPresentationAnchor) async throws -> URL {
    let giver = AnchorGiver(anchor)
    return try await withCheckedThrowingContinuation { done in
      let session = ASWebAuthenticationSession(url: url, callback: .customScheme(returnScheme)) { back, error in
        Task { @MainActor in running = nil }
        if let back { done.resume(returning: back) } else { done.resume(throwing: error ?? noConnection) }
      }
      session.presentationContextProvider = giver
      running = (session, giver)
      session.start()
    }
  }

  static func randomVerifier() -> String {
    var bytes = [UInt8](repeating: 0, count: 32)
    _ = SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes)
    return Data(bytes).base64URL
  }
}

private final class AnchorGiver: NSObject, ASWebAuthenticationPresentationContextProviding {
  let anchor: ASPresentationAnchor
  init(_ anchor: ASPresentationAnchor) { self.anchor = anchor }
  func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor { anchor }
}

extension Data {
  var base64URL: String {
    base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_")
      .replacingOccurrences(of: "=", with: "")
  }
}
