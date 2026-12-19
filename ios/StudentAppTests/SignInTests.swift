import Foundation
import StudentAPI
import Testing

@testable import StudentApp

/// The server as a test sets it: what each question is answered with, and what was asked.
actor FakeServer: StudentServer {
  var asked: [String] = []
  var refusals: [String: Refusal] = [:]
  var results = true
  private var waiting: CheckedContinuation<Void, Never>?
  private var holding = false
  private let demo: DemoServer
  init(revising: Bool = false) { demo = DemoServer(grading: .both, revising: revising) }

  func refuse(_ route: String, _ code: String?, left: Int? = nil) { refusals[route] = code.map { Refusal(code: $0, triesLeft: left) } }
  func leaveOutResults() { results = false }
  func hold() { holding = true }
  func release() {
    holding = false
    waiting?.resume()
    waiting = nil
  }

  private func note(_ route: String, _ text: String = "") throws(Refusal) {
    asked.append(text.isEmpty ? route : route + " " + text)
    if let refusal = refusals[route] { throw refusal }
  }

  func card(_ code: String) async throws(Refusal) -> CardReply {
    try note("card", code)
    return try await demo.card(code)
  }
  func verify(_ code: String, _ proof: Proof) async throws(Refusal) -> VerifyReply {
    try note("verify", code)
    return try await demo.verify(code, Proof())
  }
  func addCard(_ code: String, _ proof: Proof, session: String) async throws(Refusal) -> VerifyReply {
    try note("add-card", session)
    return try await demo.addCard(code, Proof(), session: session)
  }
  func page(_ signedIn: SignedIn) async throws(Refusal) -> PageReply {
    try note("page")
    if holding { await withCheckedContinuation { waiting = $0 } }
    var page = try await demo.page(signedIn)
    if !results { page.results = nil }
    return page
  }
  func seen(_ ids: [String], _ signedIn: SignedIn) async throws(Refusal) { try note("seen") }
  func done(session: String) async throws(Refusal) { try note("done", session) }

  // Bulletins are Demo Mode's, noted and refused here.
  private(set) var told: [[String]] = []
  private(set) var words: [String?] = []
  private var extra: [Bulletin] = []
  func post(_ bulletin: Bulletin) { extra.append(bulletin) }
  func bulletins(_ me: SignedIn) async throws(Refusal) -> BulletinsReply {
    try note("bulletins")
    var reply = try await demo.bulletins(me)
    reply.bulletins += extra
    return reply
  }
  func sawBulletins(_ ids: [String], _ me: SignedIn) async throws(Refusal) {
    told.append(ids.sorted())
    try note("bulletin-seen")
    await demo.sawBulletins(ids, me)
  }
  func react(_ word: String?, to bulletin: String, _ me: SignedIn) async throws(Refusal) -> String? {
    words.append(word)
    try note("bulletin-react")
    return await demo.react(word, to: bulletin, me)
  }
  func bulletinPages(_ file: String, _ me: SignedIn) async throws(Refusal) -> [URL] {
    try note("bulletin-files")
    return pages
  }

  // Reflect is Demo Mode's, or the questions a test sets.
  private(set) var answers: [[String: Answer]] = []
  private var questions: [ReflectionPart]?
  private var rows: [ReflectionRow]?
  func setQuestions(_ parts: [ReflectionPart]) { questions = parts }
  func setReflections(_ list: [ReflectionRow]?) { rows = list }
  func reflections(_ me: SignedIn) async throws(Refusal) -> ReflectionsReply {
    if let refusal = refusals["forms"] { throw refusal }
    if let rows { return ReflectionsReply(ok: true, questionnaires: rows) }
    return try await demo.reflections(me)
  }
  func reflection(_ id: String, _ me: SignedIn) async throws(Refusal) -> ReflectionReply {
    try note("form")
    if let questions { return ReflectionReply(ok: true, parts: questions) }
    return try await demo.reflection(id, me)
  }
  func answer(_ id: String, _ answers: [String: Answer], _ me: SignedIn) async throws(Refusal) -> String? {
    self.answers.append(answers)
    try note("answer")
    return await demo.answer(id, answers, me)
  }

  // Quizzes are Demo Mode's sample; saves are kept as they came.
  private(set) var quizSaves: [(question: String, answer: JSON?, version: Int?)] = []
  var result: QuizResultReply?
  func quizList(_ me: SignedIn) async throws(Refusal) -> QuizListReply {
    try note("quiz-list")
    return try await demo.quizList(me)
  }
  func quiz(_ id: String, newTry: Bool, _ me: SignedIn) async throws(Refusal) -> QuizReply {
    try note("quiz", newTry ? "new" : "")
    return try await demo.quiz(id, newTry: newTry, me)
  }
  func quizSave(_ id: String, question: String, _ answer: JSON?, version: Int?, _ me: SignedIn) async throws(Refusal)
    -> QuizSaveReply
  {
    try note("quiz-save")
    quizSaves.append((question, answer, version))
    return try await demo.quizSave(id, question: question, answer, version: version, me)
  }
  func quizSend(_ id: String, _ me: SignedIn) async throws(Refusal) -> QuizSendReply {
    try note("quiz-send")
    return try await demo.quizSend(id, me)
  }
  func quizResult(_ id: String, _ me: SignedIn) async throws(Refusal) -> QuizResultReply {
    try note("quiz-result")
    return result ?? QuizResultReply(ok: true, returned: false)
  }
  func quizPicture(_ id: String, quiz: String, _ me: SignedIn) async throws(Refusal) -> (URL, String) {
    try note("quiz-picture")
    return try await demo.quizPicture(id, quiz: quiz, me)
  }

  // Handing in is Demo Mode's, noted and refused here.
  private(set) var sent: [Sending] = []
  /// The puts to refuse, counted from 0.
  private var badPuts: [Int: String] = [:]
  private var puts = 0
  func refusePut(_ at: Int, _ code: String) { badPuts[puts + at] = code }
  func work(_ me: SignedIn) async throws(Refusal) -> WorkReply {
    if let refusal = refusals["work"] { throw refusal }
    return try await demo.work(me)
  }
  func feedback(_ me: SignedIn) async throws(Refusal) -> FeedbackReply { try await demo.feedback(me) }
  func start(_ sending: Sending, _ me: SignedIn) async throws(Refusal) -> StartReply {
    sent.append(sending)
    try note("start", sending.way.rawValue)
    return try await demo.start(sending, me)
  }
  func put(_ jpeg: Data, at url: URL) async throws(Refusal) {
    let at = puts
    puts += 1
    asked.append("put")
    if let code = badPuts[at] { throw Refusal(code: code) }
  }
  func finish(_ way: Way, _ submission: String, files: [String], _ me: SignedIn) async throws(Refusal) -> FinishReply {
    if let missing = refusals["missing"] {
      refusals["missing"] = nil
      throw Refusal(code: missing.code, missing: [files[0]])
    }
    try note("finish", String(files.count))
    return try await demo.finish(way, submission, files: files, me)
  }
  func unsend(_ piece: String, revision: Bool, _ me: SignedIn) async throws(Refusal) {
    try note("unsend")
    await demo.unsend(piece, revision: revision, me)
  }
  func ownPages(_ piece: String, _ me: SignedIn) async throws(Refusal) -> [WorkFile] { try await demo.ownPages(piece, me) }
  var draft: Draft?
  private(set) var saves: [WritingBody] = []
  func setDraft(_ new: Draft?) { draft = new }
  func writing(_ piece: String, _ me: SignedIn) async throws(Refusal) -> WritingReply {
    if let draft { return WritingReply(ok: true, draft: draft, sent: []) }
    return await demo.writing(piece, me)
  }
  func save(_ body: WritingBody, over rev: Int, for piece: String, _ me: SignedIn) async throws(Refusal) -> Int {
    if let draft, draft.rev != rev { throw Refusal(code: "changed", draft: draft) }
    try note("save")
    saves.append(body)
    if draft != nil { draft = Draft(body: body, rev: rev + 1) }
    return await demo.save(body, over: rev, for: piece, me)
  }

  /// A handout: its pages' pictures, by link, and its original when one was kept.
  private var files: [URL: Data] = [:]
  private var pages: [URL] = []
  private var original: URL?
  func keep(_ pictures: [Data?], original pdf: Data? = nil) {
    pages = pictures.indices.map { URL(string: "https://files.example/\($0)")! }
    files = Dictionary(uniqueKeysWithValues: zip(pages, pictures).compactMap { url, data in data.map { (url, $0) } })
    original = pdf.map { data in
      let url = URL(string: "https://files.example/original")!
      files[url] = data
      return url
    }
  }
  func handoutPages(_ id: String, _ signedIn: SignedIn) async throws(Refusal) -> [URL] {
    try note("handout-links")
    return pages
  }
  func handoutOriginal(_ id: String, _ signedIn: SignedIn) async throws(Refusal) -> URL? {
    try note("handout-original")
    return original
  }
  func file(_ url: URL) async throws(Refusal) -> Data {
    try note("file", url.lastPathComponent)
    guard let data = files[url] else { throw Refusal() }
    return data
  }
}

final class FakeStore: SessionStore, @unchecked Sendable {
  var kept: SignedIn?
  func read() -> SignedIn? { kept }
  func write(_ signedIn: SignedIn?) { kept = signedIn }
}

@MainActor @Suite struct SignInTests {
  private let server = FakeServer()
  private let store = FakeStore()

  private func signIn() async -> (Session, CardEntry) {
    let session = Session(live: server, store: store)
    let entry = CardEntry(adding: false)
    entry.typed = "p3r8 wdk4"
    await entry.open(session)
    entry.birthday = DemoServer.birthday.date
    await entry.confirm(session)
    return (session, entry)
  }
  private func asked(_ text: String) async -> Bool {
    for _ in 0..<50 {
      if await server.asked.contains(text) { return true }
      try? await Task.sleep(for: .milliseconds(10))
    }
    return false
  }

  @Test func aCardOpensTheStudentsPageAndOnlyTheTokenAndClassAreKept() async {
    let (session, entry) = await signIn()
    #expect(session.page?.name == "Science 8" && entry.typed == "P3R8-WDK4")
    #expect(store.kept == SignedIn(token: "demo", enrollment: session.page?.enrollment ?? ""))
    #expect(await server.asked.filter { !["bulletins", "quiz-list"].contains($0) } == ["card P3R8WDK4", "verify P3R8WDK4", "page"])
  }

  @Test func openingTheAppAgainNeedsNoCard() async {
    _ = await signIn()
    let again = Session(live: server, store: store)
    await again.resume()
    #expect(again.page?.name == "Science 8")
  }

  @Test func aQuickYesSendsNothing() async {
    let session = Session(live: server, store: store)
    let entry = CardEntry(adding: false)
    entry.typed = "P3R8WDK4"
    await entry.open(session)
    await entry.confirm(session)
    #expect(entry.message == "Choose your birthday or type your student number.")
    #expect(await server.asked == ["card P3R8WDK4"])
  }

  @Test func aWrongAnswerSaysHowManyTriesAreLeftAndALockedCardGoesBack() async {
    await server.refuse("verify", "wrong_identity", left: 1)
    let (session, entry) = await signIn()
    #expect(entry.message?.hasSuffix("1 try left. One more wrong try locks this card, and your teacher will need to unlock it.") == true)
    #expect(entry.steps == [.check] && session.page == nil && store.kept == nil)
    await server.refuse("verify", "card_locked")
    await entry.confirm(session)
    #expect(entry.steps.isEmpty && entry.message == Refusal(code: "card_locked").words)
  }

  @Test func noInternetKeepsTheStudentSignedIn() async {
    await server.refuse("page", "network")
    let (session, _) = await signIn()
    guard case .unreached = session.place else { Issue.record("not unreached"); return }
    #expect(store.kept != nil)
    await server.refuse("page", nil)
    await session.resume()
    #expect(session.page != nil)
  }

  @Test func aReplyWithNoResultsIsNotDrawn() async {
    await server.leaveOutResults()
    let (session, _) = await signIn()
    guard case .unreached = session.place else { Issue.record("not unreached"); return }
  }

  @Test(arguments: ["signed_out", "card_stopped", "closed", "not_found"])
  func aSessionThatIsOverSignsOutAndSaysWhy(code: String) async {
    let (session, _) = await signIn()
    await server.refuse("page", code)
    await session.lookAgain(force: true)
    #expect(session.page == nil && store.kept == nil)
    #expect(session.message == Refusal(code: code).pageWords)
  }

  @Test func signOutTellsTheServerAndForgets() async {
    let (session, _) = await signIn()
    session.signOut()
    #expect(session.page == nil && store.kept == nil && session.message == nil)
    #expect(await asked("done demo"))
  }

  @Test func anAnswerAfterSignOutIsDropped() async {
    let (session, _) = await signIn()
    await server.hold()
    let reading = Task { await session.lookAgain(force: true) }
    while await server.asked.filter({ $0 == "page" }).count < 2 { await Task.yield() }
    session.signOut()
    await server.release()
    await reading.value
    #expect(session.page == nil)
  }

  @Test func thePageIsReadAgainOnlyWhenItIsOld() async {
    let (session, _) = await signIn()
    await session.lookAgain()
    #expect(await server.asked.filter { $0 == "page" }.count == 1)
    await session.lookAgain(now: Date().addingTimeInterval(21))
    #expect(await server.asked.filter { $0 == "page" }.count == 2)
  }

  @Test func anotherCardJoinsTheSessionAndSwitchClassGoesBack() async throws {
    let (session, _) = await signIn()
    let first = try #require(session.page?.enrollment)
    let entry = CardEntry(adding: true)
    entry.typed = "ABCD2345"
    await entry.open(session)
    entry.by = .number
    entry.number = DemoServer.number
    await entry.confirm(session)
    #expect(session.page?.name == "Humanities 8" && store.kept?.token == "demo")
    #expect(session.page?.reply.classes.count == 2)
    await session.switchClass(to: first)
    #expect(session.page?.name == "Science 8" && store.kept?.enrollment == first)
  }

  @Test func openingFeedbackClearsItsDotAndTellsTheServer() async throws {
    let (session, _) = await signIn()
    let piece = try #require(session.page?.listed.first { session.isNew($0) })
    let before = session.newCount
    session.open(piece)
    #expect(session.newCount == before - 1)
    #expect(await asked("seen"))
  }

  @Test func demoModeSendsAndKeepsNothing() async {
    let session = Session(live: server, store: store)
    session.startDemo()
    let entry = CardEntry(adding: false)
    entry.typed = "anything1"
    await entry.open(session)
    await entry.confirm(session)
    #expect(session.page?.name == "Science 8")
    await session.setDemo(.both, revising: false)
    #expect(session.page?.learning?.mode == .both)
    session.signOut()
    #expect(store.kept == nil && session.demo == nil)
    #expect(await server.asked.isEmpty)
  }

  @Test func demoModeLocksTheCardAfterFiveWrongTries() async throws {
    let demo = DemoServer()
    for left in [4, 3, 2, 1] {
      await #expect(throws: Refusal(code: "wrong_identity", triesLeft: left)) { try await demo.verify("", Proof(studentNumber: "1")) }
    }
    await #expect(throws: Refusal(code: "card_locked")) { try await demo.verify("", Proof(studentNumber: "1")) }
    await #expect(throws: Refusal(code: "card_locked")) { try await demo.card("") }
  }

  @Test func aCodeIsReadFromACardsAddressOrTyped() {
    #expect(CardEntry.scanned("https://fullvision.ca/s/#P3R8WDK4") == "P3R8WDK4")
    #expect(CardEntry.scanned("p3r8-wdk4") == "P3R8WDK4")
    #expect(CardEntry.scanned("https://example.com/") == nil)
  }
}

/// Answers every request with one reply, and keeps what was asked.
private final class Wire: URLProtocol, @unchecked Sendable {
  nonisolated(unsafe) static var reply = ""
  nonisolated(unsafe) static var status = 200
  nonisolated(unsafe) static var request: URLRequest?
  nonisolated(unsafe) static var body = Data()

  override class func canInit(with request: URLRequest) -> Bool { true }
  override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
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
      (Way.new, nil, "send-start"), (.replace, nil, "replace"), (.revision, nil, "revise-start"), (.revision, 3, "writing-send"),
    ] as [(Way, Int?, String)] {
      (sending.way, sending.draft) = (way, draft)
      _ = try await server.start(sending, me)
      #expect(Wire.request?.url?.lastPathComponent == route)
      let body = try #require(JSONSerialization.jsonObject(with: Wire.body) as? [String: Any])
      #expect(body["request_id"] as? String == "r" && body["note"] as? String == "Hi" && body["draft_rev"] as? Int == draft)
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
      "text": .text("Labs"), "boxes": .boxes(["a", ""]), "choice": .choice(["Labs"], other: "Music"), "rating": .rating(4),
      "order": .ranking(["b", "a"]), "likert": .likert(["I asked": "Never"]), "core": .scale(["PAR": 3], why: ["PAR": "Yes"]),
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
      (200, "{}", nil), (409, "", nil), (400, #"{"statusCode":"409","error":"Duplicate"}"#, nil), (403, "", "refused"), (503, "", "network"),
    ] as [(Int, String, String?)] {
      (Wire.status, Wire.reply) = (status, reply)
      var code: String?
      do throws(Refusal) { try await server.put(Data([1]), at: link) } catch { code = error.code }
      #expect(code == refusal, "\(status)")
      #expect(Wire.request?.httpMethod == "PUT" && Wire.request?.value(forHTTPHeaderField: "Content-Type") == "image/jpeg")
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
    let keychain = Keychain(service: "test." + UUID().uuidString)
    let name = UUID().uuidString
    let defaults = try #require(UserDefaults(suiteName: name))
    defer { defaults.removePersistentDomain(forName: name) }
    let kept = SignedIn(token: "t", enrollment: "e")
    keychain.forgetIfReinstalled(defaults)
    keychain.write(kept)
    keychain.forgetIfReinstalled(defaults)
    #expect(keychain.read() == kept)
    defaults.removePersistentDomain(forName: name)
    keychain.forgetIfReinstalled(defaults)
    #expect(keychain.read() == nil)
  }
}
