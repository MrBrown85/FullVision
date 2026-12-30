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
    do { return try Servers.Server1.url() } catch {
      preconditionFailure("The contract's server address is not a web address: \(error)")
    }
  }

  func card(_ code: String) async throws(Refusal) -> CardReply { try await ask("card", CardRequest(code: code)) }

  func verify(_ code: String, _ proof: Proof) async throws(Refusal) -> VerifyReply {
    try await ask(
      "verify",
      VerifyRequest(code: code, birthday: proof.birthday, student_number: proof.studentNumber, password: proof.password)
    )
  }

  func addCard(_ code: String, _ proof: Proof, session: String) async throws(Refusal) -> VerifyReply {
    try await ask(
      "add-card",
      AddCardRequest(
        code: code, birthday: proof.birthday, student_number: proof.studentNumber, password: proof.password,
        session: session))
  }

  func page(_ signedIn: SignedIn) async throws(Refusal) -> PageReply {
    try await ask(
      "page", PageRequest(session: signedIn.token, enrollment_id: signedIn.enrollment, shape: ._2),
      reading: Resource.known(in:))
  }

  func seen(_ ids: [String], _ signedIn: SignedIn) async throws(Refusal) {
    let body = SeenRequest(session: signedIn.token, enrollment_id: signedIn.enrollment, assessment_ids: ids)
    let _: SeenReply = try await ask("seen", body)
  }

  func done(session: String) async throws(Refusal) {
    let _: DoneReply = try await ask("done", DoneRequest(session: session))
  }

  func handoutPages(_ id: String, _ signedIn: SignedIn) async throws(Refusal) -> [URL] {
    let reply: HandoutLinksReply = try await ask("handout-links", request(id, signedIn))
    return links(reply.pages)
  }

  private func links(_ pages: [HandoutPage]) -> [URL] {
    let urls = pages.sorted { $0.page < $1.page }.compactMap { URL(string: $0.url) }
    return urls.count == pages.count ? urls : []
  }

  func handoutOriginal(_ id: String, _ signedIn: SignedIn) async throws(Refusal) -> URL? {
    let reply: HandoutOriginalReply = try await ask("handout-original", request(id, signedIn))
    return reply.original ? reply.url.flatMap(URL.init(string:)) : nil
  }

  func handoutFile(_ id: String, _ signedIn: SignedIn) async throws(Refusal) -> HandoutFileReply {
    try await ask("handout-file", request(id, signedIn))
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

  func bulletins(_ me: SignedIn) async throws(Refusal) -> BulletinsReply {
    try await ask("bulletins", ClassRequest(session: me.token, enrollment_id: me.enrollment))
  }

  func sawBulletins(_ ids: [String], _ me: SignedIn) async throws(Refusal) {
    let _: SeenReply = try await ask(
      "bulletin-seen", BulletinSeenRequest(session: me.token, enrollment_id: me.enrollment, bulletin_ids: ids))
  }

  /// The contract's own type would leave a nil word out, and the server wants it said.
  private struct Reacting: Encodable {
    let session: String, enrollment_id: String, bulletin_id: String, word: String?
    enum Key: CodingKey { case session, enrollment_id, bulletin_id, word }

    func encode(to encoder: any Encoder) throws {
      var body = encoder.container(keyedBy: Key.self)
      try body.encode(session, forKey: .session)
      try body.encode(enrollment_id, forKey: .enrollment_id)
      try body.encode(bulletin_id, forKey: .bulletin_id)
      try body.encode(word, forKey: .word)
    }
  }

  func react(_ word: String?, to bulletin: String, _ me: SignedIn) async throws(Refusal) -> String? {
    let reply: BulletinReactReply = try await ask(
      "bulletin-react", Reacting(session: me.token, enrollment_id: me.enrollment, bulletin_id: bulletin, word: word))
    return reply.reaction
  }

  func bulletinPages(_ file: String, _ me: SignedIn) async throws(Refusal) -> [URL] {
    let reply: BulletinFilesReply = try await ask(
      "bulletin-files", BulletinFilesRequest(session: me.token, enrollment_id: me.enrollment, bulletin_file_id: file))
    return links(reply.pages)
  }

  func reflections(_ me: SignedIn) async throws(Refusal) -> ReflectionsReply {
    try await ask("forms", ClassRequest(session: me.token, enrollment_id: me.enrollment))
  }

  func reflection(_ id: String, _ me: SignedIn) async throws(Refusal) -> ReflectionReply {
    try await ask("form", ReflectionRequest(session: me.token, enrollment_id: me.enrollment, questionnaire_id: id))
  }

  /// An answer's shape is its question's, which the contract's types cannot say.
  private struct AnswersRequest: Encodable {
    let session: String, enrollment_id: String, questionnaire_id: String, answers: [String: SentAnswer]
  }

  func answer(_ id: String, _ answers: [String: Answer], _ me: SignedIn) async throws(Refusal) -> String? {
    let sent = answers.mapValues { SentAnswer(answer: $0) }
    let reply: AnswersReply = try await ask(
      "answer", AnswersRequest(session: me.token, enrollment_id: me.enrollment, questionnaire_id: id, answers: sent))
    return reply.submitted_at
  }

  func work(_ me: SignedIn) async throws(Refusal) -> WorkReply {
    try await ask("work", ClassRequest(session: me.token, enrollment_id: me.enrollment))
  }

  func feedback(_ me: SignedIn) async throws(Refusal) -> FeedbackReply {
    try await ask("feedback", FeedbackRequest(session: me.token, enrollment_id: me.enrollment, shape: ._2))
  }

  func start(_ sending: Sending, _ me: SignedIn) async throws(Refusal) -> StartReply {
    if let draft = sending.draft {
      return try await ask(
        "writing-send",
        WritingSendRequest(
          session: me.token, enrollment_id: me.enrollment, assessment_id: sending.piece, request_id: sending.request,
          pages: sending.pages, note: sending.note, intent: sending.way.rawValue, draft_rev: draft))
    }
    let route =
      switch sending.way {
      case .new: "send-start"
      case .replace: "replace"
      case .revision: "revise-start"
      }
    return try await ask(
      route,
      StartRequest(
        session: me.token, enrollment_id: me.enrollment, assessment_id: sending.piece, request_id: sending.request,
        pages: sending.pages, note: sending.note, followed_plan: sending.way == .revision ? nil : sending.followed))
  }

  /// A file already there is one that got there: an earlier try's answer was lost.
  func put(_ jpeg: Data, at url: URL) async throws(Refusal) { try await put(jpeg, as: "image/jpeg", at: url) }

  func fileStart(_ file: AloneStart, _ me: SignedIn) async throws(Refusal) -> FileStartReply {
    try await ask(
      "file-start",
      FileStartRequest(
        session: me.token, enrollment_id: me.enrollment, assessment_id: file.piece, intent: file.way.rawValue,
        kind: file.kind, bytes: file.bytes, note: file.note, followed_plan: file.followed, request_id: file.request))
  }
  func putFile(_ data: Data, type: String, at url: URL) async throws(Refusal) { try await put(data, as: type, at: url) }
  func fileFinish(_ submission: String, _ me: SignedIn) async throws(Refusal) -> FileFinishReply {
    try await ask(
      "file-finish", FileFinishRequest(session: me.token, enrollment_id: me.enrollment, submission_id: submission))
  }

  func keepOriginal(_ docx: Data, with submission: String, _ me: SignedIn) async throws(Refusal) {
    let start: OriginalStartReply = try await ask(
      "original-start",
      OriginalStartRequest(
        session: me.token, enrollment_id: me.enrollment, submission_id: submission, bytes: docx.count))
    guard let url = URL(string: start.upload_url) else { throw Refusal() }
    try await put(docx, as: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", at: url)
    let _: OriginalFinishReply = try await ask(
      "original-finish",
      OriginalFinishRequest(session: me.token, enrollment_id: me.enrollment, submission_id: submission))
  }

  private func put(_ bytes: Data, as type: String, at url: URL) async throws(Refusal) {
    var request = URLRequest(url: url)
    request.httpMethod = "PUT"
    request.setValue(type, forHTTPHeaderField: "Content-Type")
    guard let (data, response) = try? await urls.upload(for: request, from: bytes),
      let status = (response as? HTTPURLResponse)?.statusCode, status < 500
    else { throw Refusal() }
    if 200..<300 ~= status || status == 409 { return }
    let said = String(bytes: data.prefix(1000), encoding: .utf8) ?? ""
    if status == 400, said.contains(/"409"|duplicate|already exists/.ignoresCase()) { return }
    throw Refusal(code: "refused")
  }

  func finish(_ way: Way, _ submission: String, files: [String], _ me: SignedIn) async throws(Refusal) -> FinishReply {
    try await ask(
      way == .revision ? "revise-finish" : "send-finish",
      FinishRequest(session: me.token, enrollment_id: me.enrollment, submission_id: submission, files: files))
  }

  func unsend(_ piece: String, revision: Bool, _ me: SignedIn) async throws(Refusal) {
    let _: UnsendReply = try await ask(revision ? "revise-unsend" : "unsend", request(of: piece, me))
  }

  func ownPages(_ piece: String, _ me: SignedIn) async throws(Refusal) -> [WorkFile] {
    let reply: FileLinksReply = try await ask("file-links", request(of: piece, me))
    return reply.files
  }

  func groupPages(_ piece: String, _ me: SignedIn) async throws(Refusal) -> [WorkFile] {
    let reply: FileLinksReply = try await ask("group-links", request(of: piece, me))
    return reply.files
  }

  func writing(_ piece: String, _ me: SignedIn) async throws(Refusal) -> WritingReply {
    try await ask("writing", request(of: piece, me))
  }

  func save(_ body: WireWritingBody, over rev: Int, for piece: String, _ me: SignedIn) async throws(Refusal) -> Int {
    let reply: WritingSaveReply = try await ask(
      "writing-save",
      WritingSaveRequest(
        session: me.token, enrollment_id: me.enrollment, assessment_id: piece, body: body, base_rev: rev))
    return reply.rev
  }

  func markup(_ piece: String, _ me: SignedIn) async throws(Refusal) -> MarkupReply {
    try await ask("markup", request(of: piece, me))
  }

  func request(of piece: String, _ me: SignedIn) -> PieceRequest {
    PieceRequest(session: me.token, enrollment_id: me.enrollment, assessment_id: piece)
  }

  private struct Verdict: Decodable {
    let ok: Bool
    let error: String?
    let tries_left: Int?
    let closed_on: String?
    let retry_after_s: Int?
    let room: Int?
    let missing: [String]?
    let draft: Draft?
    let opens_on: String?
    let question_id: String?
    let take_id: String?

    var refusal: Refusal {
      Refusal(
        code: error ?? "network", triesLeft: tries_left, closedOn: closed_on, wait: retry_after_s, room: room,
        missing: missing, draft: draft, opensOn: opens_on, question: question_id, take: take_id)
    }
  }

  /// Every answer is pinned to Canada, and a refusal comes with status 200, as a good reply does.
  /// `reading`: what a good reply is read from, where the answer may hold what this copy of the app does not know.
  func ask<Reply: Decodable>(
    _ route: String, _ body: some Encodable, reading: (Data) -> Data = { $0 }
  ) async throws(Refusal) -> Reply {
    do {
      var request = URLRequest(
        url: base.appending(path: route).appending(queryItems: [
          .init(name: "forceFunctionRegion", value: "ca-central-1")
        ]))
      request.httpMethod = "POST"
      request.setValue("application/json", forHTTPHeaderField: "Content-Type")
      request.httpBody = try JSONEncoder().encode(body)
      let (data, _) = try await urls.data(for: request)
      let answer = try JSONDecoder().decode(Verdict.self, from: data)
      guard answer.ok else { throw answer.refusal }
      return try JSONDecoder().decode(Reply.self, from: reading(data))
    } catch {
      throw error as? Refusal ?? Refusal()
    }
  }
}
