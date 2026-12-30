import Foundation
import FullVisionKit
import StudentAPI
import Testing

@testable import StudentApp

/// Answers every request with one reply, and keeps what was asked.
private final class Wire: URLProtocol, @unchecked Sendable {
  nonisolated(unsafe) static var reply = ""
  nonisolated(unsafe) static var status = 200
  nonisolated(unsafe) static var request: URLRequest?
  nonisolated(unsafe) static var body = Data()

  override static func canInit(with request: URLRequest) -> Bool { true }
  override static func canonicalRequest(for request: URLRequest) -> URLRequest { request }
  override func stopLoading() {}
  override func startLoading() {
    Self.request = request
    if let stream = request.httpBodyStream {
      stream.open()
      var bytes = [UInt8](repeating: 0, count: 4096)
      let count = stream.read(&bytes, maxLength: bytes.count)
      Self.body = Data(bytes.prefix(max(0, count)))
    }
    let response = HTTPURLResponse(url: request.url!, statusCode: Self.status, httpVersion: nil, headerFields: nil)!
    client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
    client?.urlProtocol(self, didLoad: Data(Self.reply.utf8))
    client?.urlProtocolDidFinishLoading(self)
  }
}

@Suite(.serialized) struct LiveServerTests {
  private var server: LiveServer {
    let configuration = URLSessionConfiguration.ephemeral
    configuration.protocolClasses = [Wire.self]
    return LiveServer(configuration: configuration)
  }

  @Test func theSessionGoesInTheBodyAndTheAddressIsPinnedToCanada() async throws {
    Wire.reply = #"{"ok":true,"session_token":null,"expires_at":null,"enrollment_id":"e","classes":[]}"#
    let reply = try await server.addCard("P3R8WDK4", Proof(birthday: "2013-03-14"), session: "secret")
    #expect(reply.session_token == nil)
    let url = try #require(Wire.request?.url?.absoluteString)
    #expect(url.hasSuffix("/functions/v1/student-submit/add-card?forceFunctionRegion=ca-central-1"))
    let body = try #require(JSONSerialization.jsonObject(with: Wire.body) as? [String: String])
    #expect(body == ["code": "P3R8WDK4", "birthday": "2013-03-14", "session": "secret"])
  }

  @Test func aHandoutsPagesComeInOrderAndItsOriginalOnlyWhenOneWasKept() async throws {
    let me = SignedIn(token: "t", enrollment: "e")
    Wire.reply = #"{"ok":true,"pages":[{"page":2,"url":"https://f.example/2"},{"page":1,"url":"https://f.example/1"}]}"#
    #expect(try await server.handoutPages("h", me).map(\.lastPathComponent) == ["1", "2"])
    let body = try #require(JSONSerialization.jsonObject(with: Wire.body) as? [String: String])
    #expect(body == ["session": "t", "enrollment_id": "e", "resource_id": "h"])
    Wire.reply = #"{"ok":true,"original":false}"#
    #expect(try await server.handoutOriginal("h", me) == nil)
    Wire.reply = #"{"ok":true,"original":true,"bytes":9,"title":"Guide","url":"https://f.example/h.pdf"}"#
    #expect(try await server.handoutOriginal("h", me)?.lastPathComponent == "h.pdf")
  }

  /// The server leaves out a handout of a kind it does not know (card-routes.ts), and so does a copy of the app older
  /// than the server. The page is Demo Mode's Science 8, whose Science Fair Proposal has two handouts: what is wanted
  /// is that page as it reads today, less the one handout.
  @Test func aHandoutOfAKindThisAppDoesNotKnowIsLeftOutAndTheRestOfThePageReads() async throws {
    let me = SignedIn(token: "t", enrollment: "e")
    func text(_ page: [String: Any]) throws -> String {
      try #require(String(bytes: JSONSerialization.data(withJSONObject: page), encoding: .utf8))
    }
    let file = try Data(contentsOf: #require(Bundle.main.url(forResource: "demo", withExtension: "json")))
    let demo = try #require(JSONSerialization.jsonObject(with: file) as? [String: Any])
    var page = try #require((demo["proficiency"] as? [[String: Any]])?.first)
    var pieces = try #require(page["assessments"] as? [[String: Any]])
    let at = try #require(pieces.firstIndex { $0["title"] as? String == "Science Fair Proposal" })
    var handouts = try #require(pieces[at]["resources"] as? [[String: Any]])
    Wire.reply = try text(page)
    var wanted = try await server.page(me)
    wanted.assessments[at].resources?.remove(at: 1)

    handouts[1]["kind"] = "slides"
    pieces[at]["resources"] = handouts
    page["assessments"] = pieces
    Wire.reply = try text(page)
    let read = try? await server.page(me)
    #expect(read == wanted)
    let titles = read?.assessments.flatMap { $0.resources ?? [] }.map(\.title)
    #expect(titles == ["Proposal Planner", "Poster Checklist", "Study Guide"])
  }

  @Test func aClearedQuizAnswerGoesAsNullWithTheVersionSeen() async throws {
    let me = SignedIn(token: "t", enrollment: "e")
    Wire.reply = #"{"ok":true,"question_id":"q","saved_at":null,"version":2,"changed":[]}"#
    _ = try await server.quizSave("a", question: "q", nil, version: 2, me)
    let body = try #require(JSONSerialization.jsonObject(with: Wire.body) as? [String: Any])
    #expect(body["answer"] is NSNull && body["version"] as? Int == 2 && body["question_id"] as? String == "q")
    _ = try await server.quizSave("a", question: "q", .object(["i": .string("m")]), version: nil, me)
    let again = try #require(JSONSerialization.jsonObject(with: Wire.body) as? [String: Any])
    #expect((again["answer"] as? [String: String]) == ["i": "m"] && again["version"] == nil)
  }

  @Test func eachWayInHasItsOwnQuestion() async throws {
    let me = SignedIn(token: "t", enrollment: "e")
    Wire.reply = #"{"ok":true,"submission_id":"s","state":"sending","files":[]}"#
    var sending = Sending(way: .new, piece: "p", request: "r", pages: [], note: "Hi", draft: nil)
    for (way, draft, route) in [
      (Way.new, nil, "send-start"), (.replace, nil, "replace"), (.revision, nil, "revise-start"),
      (.revision, 3, "writing-send"),
    ] as [(Way, Int?, String)] {
      (sending.way, sending.draft) = (way, draft)
      _ = try await server.start(sending, me)
      #expect(Wire.request?.url?.lastPathComponent == route)
      let body = try #require(JSONSerialization.jsonObject(with: Wire.body) as? [String: Any])
      #expect(
        body["request_id"] as? String == "r" && body["note"] as? String == "Hi" && body["draft_rev"] as? Int == draft)
    }
  }

  @Test func takingAReactionBackSaysSo() async throws {
    Wire.reply = #"{"ok":true,"reaction":null}"#
    #expect(try await server.react(nil, to: "b", SignedIn(token: "t", enrollment: "e")) == nil)
    #expect(Wire.request?.url?.lastPathComponent == "bulletin-react")
    let body = try #require(JSONSerialization.jsonObject(with: Wire.body) as? [String: Any])
    #expect(body["word"] is NSNull && body["bulletin_id"] as? String == "b" && body["session"] as? String == "t")
  }

  @Test func eachAnswerGoesInItsQuestionsShape() async throws {
    Wire.reply = #"{"ok":true,"submitted_at":"2026-12-18T20:00:00Z"}"#
    let answers: [String: Answer] = [
      "text": .text("Labs"), "boxes": .boxes(["a", ""]), "choice": .choice(["Labs"], other: "Music"),
      "rating": .rating(4),
      "order": .ranking(["b", "a"]), "likert": .likert(["I asked": "Never"]),
      "core": .scale(["PAR": 3], why: ["PAR": "Yes"]),
      "plain": .scale(["": 2], why: [:]),
    ]
    #expect(try await server.answer("q", answers, SignedIn(token: "t", enrollment: "e")) == "2026-12-18T20:00:00Z")
    let body = try #require(JSONSerialization.jsonObject(with: Wire.body) as? [String: Any])
    #expect(Wire.request?.url?.lastPathComponent == "answer" && body["questionnaire_id"] as? String == "q")
    let sent = try #require(body["answers"] as? NSDictionary)
    let wanted: NSDictionary = [
      "text": "Labs", "boxes": ["a", ""], "choice": ["Labs", "Music"], "rating": 4, "order": ["b", "a"],
      "likert": ["I asked": "Never"], "core": ["levels": ["PAR": 3], "why": ["PAR": "Yes"]], "plain": ["level": 2],
    ]
    #expect(sent == wanted)
  }

  @Test func aPageIsUpWhenItIsTakenOrIsThereAlready() async throws {
    defer { Wire.status = 200 }
    let link = URL(string: "https://files.example/1?token=x")!
    for (status, reply, refusal) in [
      (200, "{}", nil), (409, "", nil), (400, #"{"statusCode":"409","error":"Duplicate"}"#, nil), (403, "", "refused"),
      (503, "", "network"),
    ] as [(Int, String, String?)] {
      (Wire.status, Wire.reply) = (status, reply)
      var code: String?
      do throws(Refusal) { try await server.put(Data([1]), at: link) } catch { code = error.code }
      #expect(code == refusal, "\(status)")
      #expect(
        Wire.request?.httpMethod == "PUT" && Wire.request?.value(forHTTPHeaderField: "Content-Type") == "image/jpeg")
      #expect(Wire.request?.url == link)
    }
  }

  @Test func aRefusalAndAnAnswerThatMakesNoSense() async {
    Wire.reply = #"{"ok":false,"error":"wrong_identity","tries_left":3}"#
    await #expect(throws: Refusal(code: "wrong_identity", triesLeft: 3)) { try await server.card("P3R8WDK4") }
    Wire.reply = "<html>"
    await #expect(throws: Refusal()) { try await server.card("P3R8WDK4") }
  }
}

@Suite struct KeychainTests {
  @Test func keepsOneSessionAndForgetsItWhenTheAppIsReinstalled() throws {
    let service = "test." + UUID().uuidString
    let name = UUID().uuidString
    let defaults = try #require(UserDefaults(suiteName: name))
    defer { defaults.removePersistentDomain(forName: name) }
    let kept = SignedIn(token: "t", enrollment: "e")
    let app = URL.temporaryDirectory.appending(path: name)
    let keychain = Keychain<SignedIn>(service: service, folder: app, settings: defaults)
    #expect(keychain.read() == nil)
    keychain.write(kept)
    #expect(Keychain<SignedIn>(service: service, folder: app, settings: defaults).read() == kept)
    // What an app has on the phone goes with it, but for the Keychain.
    defaults.removePersistentDomain(forName: name)
    try FileManager.default.removeItem(at: app)
    #expect(keychain.read() == nil)
  }
}
