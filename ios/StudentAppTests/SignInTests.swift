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
  private let demo = DemoServer(grading: .both)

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
    #expect(await server.asked == ["card P3R8WDK4", "verify P3R8WDK4", "page"])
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
    let piece = try #require(session.page?.work.first { session.isNew($0) })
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
    await session.setDemo(.both)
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
    let response = HTTPURLResponse(url: request.url!, statusCode: 200, httpVersion: nil, headerFields: nil)!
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
