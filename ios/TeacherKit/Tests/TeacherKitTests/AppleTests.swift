import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherKit

/// Back from Apple, the app finds out whether there is an account without making one, and keeps nothing.
@MainActor @Suite(.inTime)
struct AppleTests {
  private let server: StandInServer
  private let auth: Auth

  init() throws {
    server = try StandInServer(folder: Pack.folder)
    auth = Auth(server: server.connection)
  }

  private func makesNothing() -> Bool { server.count("bootstrap_teacher") == 0 && server.count("me") == 0 }

  @Test func anAccountIsFoundAndOpens() async throws {
    guard case .hasAccount(let session) = try await auth.apple(token: "from-apple", nonce: "once", code: "c.once")
    else {
      Issue.record("It said there is no account")
      return
    }
    let asked = try #require(server.requests.first { $0.name == "exchange" })
    #expect(asked.token == "Bearer " + session.accessToken)
    let body = try #require(try JSONSerialization.jsonObject(with: asked.body) as? [String: Any])
    #expect(body["p_class"] as? String == session.userID)
    #expect((body["p_changes"] as? [Any])?.isEmpty == true)
    #expect(makesNothing())
  }

  /// The database's own words for it (database/functions/exchange.sql).
  @Test func withNoAccountNothingIsMade() async throws {
    server.refuse("exchange", 403, #"{"code":"42501","message":"not your class"}"#)
    guard case .hasNone = try await auth.apple(token: "from-apple", nonce: "once", code: "c.once") else {
      Issue.record("It took them for a teacher with an account")
      return
    }
    #expect(makesNothing())
  }

  /// Nobody is told they have no account because the server was down, or the sign-in was refused.
  @Test(arguments: [(503, "{}"), (401, #"{"code":"PGRST301","message":"JWT expired"}"#), (403, "<html>Blocked</html>")])
  func aServerThatCannotSayIsNoAnswer(_ status: Int, _ body: String) async {
    server.refuse("exchange", status, body)
    await #expect(throws: Auth.Problem.self) {
      try await auth.apple(token: "from-apple", nonce: "once", code: "c.once")
    }
    #expect(makesNothing())
  }

  /// For the day the account goes: Apple wants back what this is traded for (supabase/functions/apple-sign-in).
  @Test(arguments: [true, false]) func applesCodeGoesToFullVision(_ hasAccount: Bool) async throws {
    if !hasAccount { server.refuse("exchange", 403, #"{"code":"42501","message":"not your class"}"#) }
    let session =
      switch try await auth.apple(token: "from-apple", nonce: "once", code: "c.once") {
      case .hasAccount(let session), .hasNone(let session): session
      }
    while server.count("apple-sign-in") == 0 { try await Task.sleep(for: .milliseconds(10)) }
    let asked = try #require(server.requests.first { $0.name == "apple-sign-in" })
    #expect(asked.token == "Bearer " + session.accessToken)
    #expect(try JSONSerialization.jsonObject(with: asked.body) as? [String: String] == ["code": "c.once"])
  }

  /// Nobody waits for it, and nobody is kept out by it.
  @Test func signingInGoesOnWithoutAnAnswerToThat() async throws {
    server.hold("apple-sign-in")
    guard case .hasAccount = try await auth.apple(token: "from-apple", nonce: "once", code: "c.once") else {
      Issue.record("It said there is no account")
      return
    }
  }

  @Test func theNameTheyChooseGoesOnTheNewAccount() async throws {
    let named = try await auth.named(server.session(), "Ms. Chen")
    #expect(named.displayName == "Ms. Chen")
  }
}
