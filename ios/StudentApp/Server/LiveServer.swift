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
    try await ask("page", PageRequest(session: signedIn.token, enrollment_id: signedIn.enrollment, shape: ._2))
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
    try await ask("feedback", ClassRequest(session: me.token, enrollment_id: me.enrollment))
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
        pages: sending.pages, note: sending.note))
  }

  /// A file already there is one that got there: an earlier try's answer was lost.
  func put(_ jpeg: Data, at url: URL) async throws(Refusal) {
    var request = URLRequest(url: url)
    request.httpMethod = "PUT"
    request.setValue("image/jpeg", forHTTPHeaderField: "Content-Type")
    guard let (data, response) = try? await urls.upload(for: request, from: jpeg),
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

  func writing(_ piece: String, _ me: SignedIn) async throws(Refusal) -> WritingReply {
    try await ask("writing", request(of: piece, me))
  }

  func save(_ body: WritingBody, over rev: Int, for piece: String, _ me: SignedIn) async throws(Refusal) -> Int {
    let reply: WritingSaveReply = try await ask(
      "writing-save",
      WritingSaveRequest(
        session: me.token, enrollment_id: me.enrollment, assessment_id: piece, body: body, base_rev: rev))
    return reply.rev
  }

  func quizList(_ me: SignedIn) async throws(Refusal) -> QuizListReply {
    try await ask("quiz-list", ClassRequest(session: me.token, enrollment_id: me.enrollment))
  }
  func quiz(_ id: String, newTry: Bool, _ me: SignedIn) async throws(Refusal) -> QuizReply {
    try await ask(
      "quiz",
      QuizRequest(session: me.token, enrollment_id: me.enrollment, assessment_id: id, new_try: newTry ? true : nil))
  }
  func quizSave(_ id: String, question: String, _ answer: JSON?, version: Int?, _ me: SignedIn) async throws(Refusal)
    -> QuizSaveReply
  {
    try await ask(
      "quiz-save",
      QuizSaving(
        session: me.token, enrollment_id: me.enrollment, assessment_id: id, question_id: question, answer: answer,
        version: version))
  }
  func quizSend(_ id: String, _ me: SignedIn) async throws(Refusal) -> QuizSendReply {
    try await ask("quiz-send", request(of: id, me))
  }
  func quizResult(_ id: String, _ me: SignedIn) async throws(Refusal) -> QuizResultReply {
    try await ask("quiz-result", request(of: id, me))
  }
  func quizPicture(_ id: String, quiz: String, _ me: SignedIn) async throws(Refusal) -> (URL, String) {
    let reply: QuizPictureReply = try await ask(
      "quiz-picture",
      QuizPictureRequest(session: me.token, enrollment_id: me.enrollment, assessment_id: quiz, picture_id: id))
    guard let url = URL(string: reply.url) else { throw Refusal() }
    return (url, reply.description ?? "")
  }

  /// quiz-save's body as the contract has it: the answer goes as null to clear it.
  private struct QuizSaving: Encodable {
    let session: String
    let enrollment_id: String
    let assessment_id: String
    let question_id: String
    let answer: JSON?
    let version: Int?
    func encode(to encoder: Encoder) throws {
      var c = encoder.container(keyedBy: CodingKeys.self)
      try c.encode(session, forKey: .session)
      try c.encode(enrollment_id, forKey: .enrollment_id)
      try c.encode(assessment_id, forKey: .assessment_id)
      try c.encode(question_id, forKey: .question_id)
      try c.encode(answer, forKey: .answer)
      try c.encodeIfPresent(version, forKey: .version)
    }
    enum CodingKeys: CodingKey { case session, enrollment_id, assessment_id, question_id, answer, version }
  }

  private func request(of piece: String, _ me: SignedIn) -> PieceRequest {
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

    var refusal: Refusal {
      Refusal(
        code: error ?? "network", triesLeft: tries_left, closedOn: closed_on, wait: retry_after_s, room: room,
        missing: missing, draft: draft, opensOn: opens_on, question: question_id)
    }
  }

  /// Every answer is pinned to Canada, and a refusal comes with status 200, as a good reply does.
  func ask<Reply: Decodable>(_ route: String, _ body: some Encodable) async throws(Refusal) -> Reply {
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
      return try JSONDecoder().decode(Reply.self, from: data)
    } catch {
      throw error as? Refusal ?? Refusal()
    }
  }
}
