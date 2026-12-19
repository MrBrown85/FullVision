import Foundation
import StudentAPI

/// student-submit, as docs/api/student-app.json describes it. The session goes in the body and never in the address,
/// and nothing that is asked or answered is kept on the device.
struct LiveServer: StudentServer {
  let base: URL
  let urls: URLSession

  init(base: URL = Self.address, configuration: URLSessionConfiguration = .ephemeral) {
    configuration.urlCache = nil
    configuration.httpCookieStorage = nil
    configuration.timeoutIntervalForRequest = 30
    self.base = base
    urls = URLSession(configuration: configuration)
  }

  /// The contract's address. A build for testing can be pointed at ios/local-server.mjs.
  static var address: URL {
    #if DEBUG
      if let local = ProcessInfo.processInfo.environment["FV_SERVER"].flatMap(URL.init(string:)) { return local }
    #endif
    return try! Servers.Server1.url()
  }

  func card(_ code: String) async throws(Refusal) -> CardReply { try await ask("card", CardRequest(code: code)) }

  func verify(_ code: String, _ proof: Proof) async throws(Refusal) -> VerifyReply {
    try await ask(
      "verify",
      VerifyRequest(code: code, birthday: proof.birthday, student_number: proof.studentNumber, password: proof.password))
  }

  func addCard(_ code: String, _ proof: Proof, session: String) async throws(Refusal) -> VerifyReply {
    try await ask(
      "add-card",
      AddCardRequest(
        code: code, birthday: proof.birthday, student_number: proof.studentNumber, password: proof.password,
        session: session))
  }

  func page(_ signedIn: SignedIn) async throws(Refusal) -> PageReply {
    try await ask("page", PageRequest(session: signedIn.token, enrollment_id: signedIn.enrollment, shape: ._2))
  }

  func seen(_ ids: [String], _ signedIn: SignedIn) async throws(Refusal) {
    let body = SeenRequest(session: signedIn.token, enrollment_id: signedIn.enrollment, assessment_ids: ids)
    let _: SeenReply = try await ask("seen", body)
  }

  func done(session: String) async throws(Refusal) { let _: DoneReply = try await ask("done", DoneRequest(session: session)) }

  func handoutPages(_ id: String, _ signedIn: SignedIn) async throws(Refusal) -> [URL] {
    let reply: HandoutLinksReply = try await ask("handout-links", request(id, signedIn))
    let urls = reply.pages.sorted { $0.page < $1.page }.compactMap { URL(string: $0.url) }
    return urls.count == reply.pages.count ? urls : []
  }

  func handoutOriginal(_ id: String, _ signedIn: SignedIn) async throws(Refusal) -> URL? {
    let reply: HandoutOriginalReply = try await ask("handout-original", request(id, signedIn))
    return reply.original ? reply.url.flatMap(URL.init(string:)) : nil
  }

  private func request(_ id: String, _ signedIn: SignedIn) -> HandoutRequest {
    HandoutRequest(session: signedIn.token, enrollment_id: signedIn.enrollment, resource_id: id)
  }

  /// A link carries its own key, so nothing about the student goes with it.
  func file(_ url: URL) async throws(Refusal) -> Data {
    guard let (data, response) = try? await urls.data(from: url), (response as? HTTPURLResponse)?.statusCode == 200
    else { throw Refusal() }
    return data
  }

  private struct Answer: Decodable {
    let ok: Bool
    let error: String?
    let tries_left: Int?
  }

  /// Every answer is pinned to Canada, and a refusal comes with status 200, as a good reply does.
  private func ask<Reply: Decodable>(_ route: String, _ body: some Encodable) async throws(Refusal) -> Reply {
    do {
      var request = URLRequest(
        url: base.appending(path: route).appending(queryItems: [.init(name: "forceFunctionRegion", value: "ca-central-1")]))
      request.httpMethod = "POST"
      request.setValue("application/json", forHTTPHeaderField: "Content-Type")
      request.httpBody = try JSONEncoder().encode(body)
      let (data, _) = try await urls.data(for: request)
      let answer = try JSONDecoder().decode(Answer.self, from: data)
      guard answer.ok else { throw Refusal(code: answer.error ?? "network", triesLeft: answer.tries_left) }
      return try JSONDecoder().decode(Reply.self, from: data)
    } catch {
      throw error as? Refusal ?? Refusal()
    }
  }
}
