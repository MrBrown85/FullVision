import FullVisionKit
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
  let demo: DemoServer
  init(revising: Bool = false, recording: DemoClass.RecSample = .none) {
    demo = DemoServer(grading: .both, revising: revising, recording: recording)
  }

  func refuse(_ route: String, _ code: String?, left: Int? = nil) {
    refusals[route] = code.map { Refusal(code: $0, triesLeft: left) }
  }
  func leaveOutResults() { results = false }
  private var next: CardReply?
  func nextCard(_ card: CardReply) { next = card }
  func hold() { holding = true }
  func release() {
    holding = false
    waiting?.resume()
    waiting = nil
  }

  func note(_ route: String, _ text: String = "") throws(Refusal) {
    asked.append(text.isEmpty ? route : route + " " + text)
    if let refusal = refusals[route] { throw refusal }
  }

  func card(_ code: String) async throws(Refusal) -> CardReply {
    try note("card", code)
    if let next { return next }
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
  /// A save lands and the phone never hears that it did.
  private var losing = false
  /// A save is on its way until it is let through.
  private var saveHeld = false
  var result: QuizResultReply?
  func quizList(_ me: SignedIn) async throws(Refusal) -> QuizListReply {
    try note("quiz-list")
    return try await demo.quizList(me)
  }
  func quiz(_ id: String, newTry: Bool, _ me: SignedIn) async throws(Refusal) -> QuizReply {
    try note("quiz", newTry ? "new" : "")
    return try await demo.quiz(id, newTry: newTry, me)
  }
  func quizSend(_ id: String, _ me: SignedIn) async throws(Refusal) -> QuizSendReply {
    try note("quiz-send")
    return try await demo.quizSend(id, me)
  }
  func quizResult(_ id: String, _ me: SignedIn) async throws(Refusal) -> QuizResultReply {
    try note("quiz-result")
    return result ?? QuizResultReply(ok: true, returned: false)
  }
  private(set) var fixed: [QuizFixing] = []
  var fixRefusal: Refusal?
  func refuseFixes(_ refusal: Refusal?) { fixRefusal = refusal }
  func quizFix(_ id: String, _ fixes: [QuizFixing], _ me: SignedIn) async throws(Refusal) {
    try note("quiz-fix")
    if let fixRefusal { throw fixRefusal }
    fixed = fixes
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
  /// Demo Mode's group piece, only for a test that asks for it: the others hand in the poster on their own.
  var groups = false
  func useGroups() { groups = true }
  func groupWork(_ me: SignedIn) async throws(Refusal) -> GroupWorkReply {
    try note("group-work")
    return groups ? try await demo.groupWork(me) : GroupWorkReply(ok: true, assessments: [])
  }
  private(set) var teamChanges: [TeamChange] = []
  func team(_ piece: String, _ change: TeamChange, _ me: SignedIn) async throws(Refusal) -> Team {
    try note("team")
    teamChanges.append(change)
    return try await demo.team(piece, change, me)
  }
  private(set) var reflectionsSent: [ReflectionSent] = []
  private(set) var repliesSent: [ReplySent] = []
  private(set) var answersSeen: [[String]] = []
  func reflect(_ piece: String, _ sent: ReflectionSent, _ me: SignedIn) async throws(Refusal) -> Reflection {
    try note("reflect")
    reflectionsSent.append(sent)
    return try await demo.reflect(piece, sent, me)
  }
  func reply(_ piece: String, _ sent: ReplySent, _ me: SignedIn) async throws(Refusal) -> Reflection {
    try note("reply")
    repliesSent.append(sent)
    return try await demo.reply(piece, sent, me)
  }
  func answerSeen(_ pieces: [String], _ me: SignedIn) async throws(Refusal) {
    try note("answer-seen")
    answersSeen.append(pieces)
  }
  func start(_ sending: Sending, _ me: SignedIn) async throws(Refusal) -> StartReply {
    sent.append(sending)
    try note("start", sending.way.rawValue)
    if let refusal = refusals[sending.request] { throw refusal }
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
  func ownPages(_ piece: String, _ me: SignedIn) async throws(Refusal) -> [WorkFile] {
    try await demo.ownPages(piece, me)
  }
  func markup(_ piece: String, _ me: SignedIn) async throws(Refusal) -> MarkupReply {
    try note("markup")
    return try await demo.markup(piece, me)
  }
  /// A group-mate's two pages, then the student's own.
  func groupPages(_ piece: String, _ me: SignedIn) async throws(Refusal) -> [WorkFile] {
    try note("group-links")
    guard let picture = URL(string: "demo:cell-lab-cece-1") else { throw Refusal() }
    files[picture] = try await demo.file(picture)
    let other = (1...2).map {
      WorkFile(
        file_id: "mate-\($0)", submission_id: "mate", version: 1, page: $0, url: "demo:cell-lab-cece-1",
        thumb_url: "demo:cell-lab-cece-1", mine: false)
    }
    return other + (try await demo.ownPages(piece, me))
  }
  var draft: Draft?
  private(set) var saves: [WritingBody] = []
  func setDraft(_ new: Draft?) { draft = new }
  func writing(_ piece: String, _ me: SignedIn) async throws(Refusal) -> WritingReply {
    if let draft { return WritingReply(ok: true, draft: draft, sent: []) }
    return await demo.writing(piece, me)
  }
  /// A save takes a moment to reach the server, as a real one does.
  private var slowly = 0
  func answerSlowly(_ ms: Int = 20) { slowly = ms }
  func save(_ body: WireWritingBody, over rev: Int, for piece: String, _ me: SignedIn) async throws(Refusal) -> Int {
    if slowly > 0 { try? await Task.sleep(for: .milliseconds(slowly)) }
    if let draft, draft.rev != rev { throw Refusal(code: "changed", draft: draft) }
    try note("save")
    saves.append(WritingBody(body))
    if draft != nil { draft = Draft(body: body, rev: rev + 1) }
    return await demo.save(body, over: rev, for: piece, me)
  }

  /// A handout: its pages' pictures, by link, and its original when one was kept.
  var files: [URL: Data] = [:]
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
  /// Files handed in as they are (FakeServer+Files.swift): the start asked, and the bytes put; Word files kept for
  /// the teacher: the submission and the size.
  var alones: [AloneStart] = [], alonePuts: [String: Int] = [:], originals: [String: Int] = [:]
  func handoutOriginal(_ id: String, _ signedIn: SignedIn) async throws(Refusal) -> URL? {
    try note("handout-original")
    return original
  }
  /// Handouts that are a web page, a text file or a book, by id.
  var handoutFiles: [String: HandoutFileReply] = [:]
  func file(_ url: URL) async throws(Refusal) -> Data {
    try note("file", url.lastPathComponent)
    if url.scheme == "demo-take" { return try await demo.file(url) }
    guard let data = files[url] else { throw Refusal() }
    return data
  }
}

final class FakeStore: SessionStore, @unchecked Sendable {
  var kept: SignedIn?
  /// The phone is locked: what is kept can't be read, or changed for another.
  var isLocked = false
  /// What is kept can't be read for another reason.
  var isUnreadable = false
  /// What is kept can't be deleted.
  var isStuck = false
  func look() -> Kept<SignedIn> {
    if isLocked { return .locked }
    return isUnreadable ? .unreadable : kept.map { .found($0) } ?? .nothing
  }
  func forget() -> Bool {
    if !isStuck { kept = nil }
    return kept == nil
  }
  func write(_ signedIn: SignedIn?) { if signedIn == nil || !isLocked { kept = signedIn } }
}

extension FakeServer {
  func loseReplies(_ on: Bool) { losing = on }
  func holdSaves(_ on: Bool) { saveHeld = on }
  func quizSave(_ id: String, question: String, _ answer: JSON?, version: Int?, _ me: SignedIn) async throws(Refusal)
    -> QuizSaveReply
  {
    try note("quiz-save")
    while saveHeld { try? await Task.sleep(for: .milliseconds(10)) }
    quizSaves.append((question, answer, version))
    let reply = try await demo.quizSave(id, question: question, answer, version: version, me)
    if losing { throw Refusal(code: "network") }
    return reply
  }
}

/// Waits until `done` is true, up to 10 s. A save lands after a timer and a reply, and GitHub's simulator can be
/// hundreds of times slower than this Mac's, so a test waits for what it checks, never for a set time.
@MainActor func until(_ done: () async -> Bool) async throws {
  for _ in 0..<500 where !(await done()) { try await Task.sleep(for: .milliseconds(20)) }
}
