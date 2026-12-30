import Foundation
import StudentAPI
import Testing

@testable import StudentApp

/// A save. A quiz answer made with no connection is kept on the phone, and the student is told it is saved there. It
/// goes to the server the next time the app reads the class with a connection, whether or not that quiz is opened
/// again: found by hand on Dec 30 2026, when it went only once Continue Quiz was tapped.
///
/// Each test reads the answer back from the server's own try and from the phone's folder, never from what the app says
/// it sent. The server is Demo Mode's behind the tests' stand-in, on one phone.
@MainActor @Suite struct KeptQuizAnswersTests {
  private let server = FakeServer(), store = FakeStore()
  private let outbox = Outbox(folder: Self.folder()), takes = KeptTakes(folder: Self.folder())
  private let drafts = Drafts(folder: Self.folder()), shelf = Shelf(folder: Self.folder())
  private let pages = LastPages(drafts: Drafts(folder: Self.folder())), widgets = Self.folder()
  private let device = UserDefaults(suiteName: UUID().uuidString)!
  /// The quiz answers this phone keeps.
  private let onPhone = Drafts(folder: Self.folder())

  private static func folder() -> URL { .temporaryDirectory.appending(path: "KeptQuiz-" + UUID().uuidString) }

  /// The app started on this phone: what one visit kept, the next one finds.
  private func start() -> Session {
    Session(
      live: server, store: store, outbox: outbox, drafts: drafts, quizWaiting: onPhone, device: device,
      shelf: shelf, lastPages: pages, outside: Outside(folder: widgets), takes: takes)
  }

  /// What a visit left behind: an answer typed with no connection, new to this run.
  private struct Left {
    let session: Session, quiz: TakingQuiz, me: SignedIn
    let question: String, answer: JSON?
  }

  /// A student signs in and opens the sample quiz.
  private func openQuiz() async throws -> (Session, TakingQuiz) {
    let session = start()
    let entry = CardEntry(adding: false)
    entry.typed = "P3R8WDK4"
    await entry.open(session)
    entry.birthday = DemoServer.birthday.date
    await entry.confirm(session)
    let quizzes = try #require(session.quizzes)
    let sample = try DemoClass.quiz().aid
    let piece = try #require(session.page?.piece(sample))
    quizzes.take(piece, line: "")
    let quiz = try #require(quizzes.open)
    try await until { quiz.mode != .loading }
    return (session, quiz)
  }

  /// And answers one question while saves cannot reach the server.
  private func answerWithNoConnection() async throws -> Left {
    let (session, quiz) = try await openQuiz()
    let words = try #require(quiz.questions.first { $0.kind == .short })
    return try await offline(JSON.string("Mitosis " + UUID().uuidString), words, session, quiz)
  }

  private func offline(_ answer: JSON?, _ q: QuizItemQuestion, _ session: Session, _ quiz: TakingQuiz) async throws
    -> Left
  {
    await server.refuse("quiz-save", "network")
    quiz.set(answer, for: q)
    try await until { quiz.saving == .offline && !onPhone.isEmpty }
    return Left(session: session, quiz: quiz, me: try #require(store.kept), question: q.id, answer: answer)
  }

  /// One answer saved with a connection, which the server keeps in its own form (fv.quiz_answer), then changed with
  /// none. The app is closed and opened again with one.
  private func changed(
    _ which: @escaping (QuizItemQuestion) -> Bool, _ first: (QuizItemQuestion) -> JSON,
    keptAs: (QuizItemQuestion) -> JSON, then: (QuizItemQuestion) -> JSON?
  ) async throws -> Left {
    let (session, quiz) = try await openQuiz()
    let q = try #require(quiz.questions.first(where: which))
    quiz.set(first(q), for: q)
    try await until { await !server.quizSaves.isEmpty && onPhone.isEmpty }
    _ = try await server.demo.quizSave(quiz.id, question: q.id, keptAs(q), version: nil, try #require(store.kept))
    let left = try await offline(then(q), q, session, quiz)
    left.quiz.stop()
    await server.refuse("quiz-save", nil)
    await start().resume()
    try await until { onPhone.isEmpty }
    return left
  }

  /// The answer the server holds for a question, read from the try itself.
  private func onServer(_ left: Left) async throws -> JSON? {
    let reply = try await server.demo.quiz(left.quiz.id, newTry: false, left.me)
    return JSON(reply.answers.json[left.question])
  }

  /// The answer the phone still keeps for a question.
  private func kept(_ left: Left) -> JSON? {
    onPhone.read(left.me.enrollment, left.quiz.id, as: [String: TakingQuiz.Waiting].self)?[left.question]?.value
  }

  private func asked(_ route: String) async -> Int { await server.asked.count { $0 == route } }

  /// The bus: answered with no connection, the app closed, then opened again where there is one. The quiz is not
  /// opened again. By hand: the server holds the answer typed, and the phone keeps nothing.
  @Test func anAnswerKeptOnThePhoneGoesWhenTheClassIsNextReadWithoutTheQuizOpened() async throws {
    let left = try await answerWithNoConnection()
    // The app closes: nothing of that visit sends any more.
    left.quiz.stop()
    let before = try await onServer(left)
    #expect(before == nil && kept(left) == left.answer)
    await server.refuse("quiz-save", nil)

    let again = start()
    await again.resume()
    try await until { onPhone.isEmpty }

    let after = try await onServer(left)
    #expect(after == left.answer)
    #expect(onPhone.isEmpty)
    #expect(again.quizzes?.open == nil)
  }

  /// Opened again while saves still cannot reach the server: the answer is tried, does not land, and stays on the
  /// phone. It goes at the next read that has a connection. By hand: kept after the failed try, then on the server.
  @Test func anAnswerThatStillCannotBeSentStaysOnThePhoneForTheNextRead() async throws {
    let left = try await answerWithNoConnection()
    left.quiz.stop()
    let tries = await asked("quiz-save")

    let again = start()
    await again.resume()
    try await until { await asked("quiz-save") > tries }
    #expect(await asked("quiz-save") > tries)
    let stillOnServer = try await onServer(left)
    #expect(stillOnServer == nil && kept(left) == left.answer)

    await server.refuse("quiz-save", nil)
    await again.lookAgain(force: true)
    try await until { onPhone.isEmpty }
    let after = try await onServer(left)
    #expect(after == left.answer)
    #expect(onPhone.isEmpty && again.quizzes?.open == nil)
  }

  /// One sender a quiz. While the quiz is open its own saver sends what waits, so a read of the class must not send
  /// it as well: of two senders, the one with the older answer could land last. By hand: the answer saved once.
  @Test func aQuizThatIsOpenSendsItsOwnAnswerAndTheReadSendsNothing() async throws {
    let left = try await answerWithNoConnection()
    await server.refuse("quiz-save", nil)
    let lists = await asked("quiz-list"), opens = await asked("quiz")

    await left.session.lookAgain(force: true)
    try await until { await asked("quiz-list") > lists }
    left.quiz.tryAgain()
    try await until { onPhone.isEmpty }
    // A second sender would have started when the class was read. It is given half a second to show itself.
    for _ in 0..<25 where (await saves(of: left)) < 2 { try await Task.sleep(for: .milliseconds(20)) }

    #expect(await saves(of: left) == 1)
    #expect(await asked("quiz") == opens)
    let after = try await onServer(left)
    #expect(after == left.answer && onPhone.isEmpty)
  }

  /// Answered on the phone with no connection, then answered again on a Chromebook. The Chromebook's is the newer one,
  /// so the phone must not put its own over it unasked. By hand: the server keeps the Chromebook's answer, and the
  /// phone keeps its own for when the quiz is opened.
  @Test func anAnswerGivenSinceOnAnotherDeviceIsNotReplacedByTheOneOnThePhone() async throws {
    let left = try await answerWithNoConnection()
    left.quiz.stop()
    await server.refuse("quiz-save", nil)
    let newer = JSON.string("From the Chromebook")
    _ = try await server.demo.quizSave(left.quiz.id, question: left.question, newer, version: nil, left.me)
    let asks = await asked("quiz") + asked("quiz-save")

    let again = start()
    await again.resume()
    try await until { await asked("quiz") + asked("quiz-save") > asks }
    try await Task.sleep(for: .milliseconds(300))

    let after = try await onServer(left)
    #expect(after == newer)
    #expect(kept(left) == left.answer)
  }

  /// An answer the server will not take stays on the phone: the student is told when the quiz is opened, and loses
  /// nothing before then.
  @Test func anAnswerTheServerRefusesStaysOnThePhone() async throws {
    let left = try await answerWithNoConnection()
    left.quiz.stop()
    await server.refuse("quiz-save", "bad_answer")
    let tries = await asked("quiz-save")

    let again = start()
    await again.resume()
    try await until { await asked("quiz-save") > tries }
    try await Task.sleep(for: .milliseconds(300))

    #expect(await asked("quiz-save") > tries && kept(left) == left.answer)
  }

  /// The server trims what is typed. A pause after a space saved "The cell ", which it keeps as "The cell": still what
  /// this phone sent, so the rest of the sentence goes. By hand: the whole sentence is on the server.
  @Test func wordsFinishedWithNoConnectionGoThoughTheServerTrimmedTheFirstOfThem() async throws {
    let left = try await changed(
      { $0.kind == .short }, { _ in .string("The cell ") }, keptAs: { _ in .string("The cell") },
      then: { _ in .string("The cell divides") })
    let after = try await onServer(left)
    #expect(after == .string("The cell divides") && onPhone.isEmpty)
  }

  /// Pick All That Apply: the phone keeps the order pressed, the server its own.
  @Test func choicesGoThoughTheServerPutTheFirstOfThemInItsOwnOrder() async throws {
    let two = { (q: QuizItemQuestion) in q.choices.map(\.id).sorted().prefix(2).map(JSON.string) }
    let left = try await changed(
      { $0.multiple }, { .array(two($0).reversed()) }, keptAs: { .array(two($0)) }, then: { .array([two($0)[1]]) })
    let after = try await onServer(left)
    #expect(after == left.answer && onPhone.isEmpty)
  }

  /// Fill in the Blanks: the server trims each and leaves out the empty ones.
  @Test func blanksGoThoughTheServerLeftOutTheEmptyOnes() async throws {
    let fill = { (q: QuizItemQuestion, words: String) in
      JSON.object(Dictionary(uniqueKeysWithValues: q.blankIds.enumerated().map { ($1, .string($0 == 0 ? words : "")) }))
    }
    let left = try await changed(
      { $0.kind == .blanks }, { fill($0, "leaf ") }, keptAs: { .object([$0.blankIds[0]: .string("leaf")]) },
      then: { fill($0, "root") })
    let after = try await onServer(left)
    #expect(after == left.answer && onPhone.isEmpty)
  }

  /// An answer taken away with no connection is taken away on the server too.
  @Test func anAnswerClearedWithNoConnectionIsClearedOnTheServer() async throws {
    let left = try await changed(
      { $0.kind == .short }, { _ in .string("Osmosis") }, keptAs: { _ in .string("Osmosis") }, then: { _ in nil })
    let after = try await onServer(left)
    #expect(after == nil && onPhone.isEmpty)
  }

  /// A save landed and the phone never heard, then the answer was changed. What the server holds could as well be
  /// another device's, so the change waits for the quiz to be opened.
  @Test func aChangeOverAnAnswerThatLandedUnheardWaitsForTheQuiz() async throws {
    let (session, quiz) = try await openQuiz()
    let q = try #require(quiz.questions.first { $0.kind == .short })
    await server.loseReplies(true)
    quiz.set(.string("Osmosis"), for: q)
    try await until { quiz.saving == .offline }
    await server.loseReplies(false)
    let left = try await offline(.string("Diffusion"), q, session, quiz)
    left.quiz.stop()
    await server.refuse("quiz-save", nil)

    try await readAndSettle()
    let after = try await onServer(left)
    #expect(after == .string("Osmosis") && kept(left) == .string("Diffusion"))
  }

  /// True, then False, both with no connection; then True on a Chromebook. That True is the newer answer, though this
  /// phone once tried to send the same one. By hand: the server keeps True.
  @Test func anotherDevicesAnswerIsNotTakenForOneThisPhoneTriedToSend() async throws {
    let (session, quiz) = try await openQuiz()
    let q = try #require(quiz.questions.first { $0.kind == .trueFalse })
    _ = try await offline(.bool(true), q, session, quiz)
    let tries = await asked("quiz-save")
    let left = try await offline(.bool(false), q, session, quiz)
    try await until { await asked("quiz-save") > tries }
    left.quiz.stop()
    _ = try await server.demo.quizSave(left.quiz.id, question: q.id, .bool(true), version: nil, left.me)
    await server.refuse("quiz-save", nil)

    try await readAndSettle()
    let after = try await onServer(left)
    #expect(after == .bool(true) && kept(left) == .bool(false))
  }
}

extension KeptQuizAnswersTests {
  /// The quiz opened and closed again while saves fail does not make the phone's older answer the newer one.
  @Test func openingTheQuizWithNoConnectionDoesNotLetTheOlderAnswerGoLater() async throws {
    let left = try await answerWithNoConnection()
    left.quiz.stop()
    let newer = JSON.string("From the Chromebook")
    _ = try await server.demo.quizSave(left.quiz.id, question: left.question, newer, version: nil, left.me)
    let again = start()
    await again.resume()
    let quizzes = try #require(again.quizzes)
    quizzes.take(try #require(again.page?.piece(left.quiz.id)), line: "")
    let quiz = try #require(quizzes.open)
    try await until { quiz.saving == .offline }
    quiz.stop()
    await server.refuse("quiz-save", nil)

    try await readAndSettle()
    let after = try await onServer(left)
    #expect(after == newer && kept(left) == left.answer)
  }

  /// An answer kept from the first try is not put into the second.
  @Test func anAnswerFromAnEarlierTryStaysOutOfTheNext() async throws {
    let left = try await answerWithNoConnection()
    left.quiz.stop()
    await server.refuse("quiz-save", nil)
    _ = try await server.demo.quizSend(left.quiz.id, left.me)
    _ = try await server.demo.quiz(left.quiz.id, newTry: true, left.me)

    try await readAndSettle()
    let after = try await onServer(left)
    #expect(after == nil && kept(left) == left.answer)
  }

  /// Kept by the app before this one, which did not say what it was over: it waits for the quiz to be opened.
  @Test func anAnswerKeptByAnOlderAppWaitsForTheQuiz() async throws {
    let left = try await answerWithNoConnection()
    left.quiz.stop()
    await server.refuse("quiz-save", nil)
    onPhone.keep([left.question: TakingQuiz.Waiting(value: left.answer, version: 1)], left.me.enrollment, left.quiz.id)

    try await readAndSettle()
    let after = try await onServer(left)
    #expect(after == nil && kept(left) == left.answer)
  }

  /// The quiz opened while its kept answer is on its way waits for it, so an answer given then is the last to land.
  @Test func aQuizOpenedWhileItsAnswerIsOnItsWayWaitsForIt() async throws {
    let left = try await answerWithNoConnection()
    left.quiz.stop()
    await server.refuse("quiz-save", nil)
    await server.holdSaves(true)
    let tries = await asked("quiz-save")
    let again = start()
    await again.resume()
    try await until { await asked("quiz-save") > tries }
    let opens = await asked("quiz")
    let quizzes = try #require(again.quizzes)
    quizzes.take(try #require(again.page?.piece(left.quiz.id)), line: "")
    let quiz = try #require(quizzes.open)
    try await Task.sleep(for: .milliseconds(300))
    #expect(await asked("quiz") == opens && quiz.mode == .loading)

    await server.holdSaves(false)
    try await until { quiz.mode != .loading }
    quiz.carryOn()
    let q = try #require(quiz.questions.first { $0.id == left.question })
    #expect(quiz.answer(q) == left.answer)
    quiz.set(.string("Newest"), for: q)
    try await until { await server.quizSaves.last?.answer == .string("Newest") && onPhone.isEmpty }
    let after = try await onServer(left)
    #expect(after == .string("Newest"))
  }

  /// The app opened again, the class read, and time for a kept answer to go if it is going to.
  private func readAndSettle() async throws {
    let opens = await asked("quiz")
    await start().resume()
    try await until { await asked("quiz") > opens }
    try await Task.sleep(for: .milliseconds(300))
  }

  /// How many times the server took the answer.
  private func saves(of left: Left) async -> Int {
    await server.quizSaves.count { $0.question == left.question && $0.answer == left.answer }
  }
}
