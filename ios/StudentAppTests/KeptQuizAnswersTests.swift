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
    let question: String, answer: JSON
  }

  /// A student signs in, opens the sample quiz and answers one question while saves cannot reach the server.
  private func answerWithNoConnection() async throws -> Left {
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
    await server.refuse("quiz-save", "network")
    let words = try #require(quiz.questions.first { $0.kind == .short })
    let answer = JSON.string("Mitosis " + UUID().uuidString)
    quiz.set(answer, for: words)
    try await until { quiz.saving == .offline }
    return Left(session: session, quiz: quiz, me: try #require(store.kept), question: words.id, answer: answer)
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
    let lists = await asked("quiz-list")

    await left.session.lookAgain(force: true)
    try await until { await asked("quiz-list") > lists }
    left.quiz.tryAgain()
    try await until { onPhone.isEmpty }
    // A second sender would have started when the class was read. It is given half a second to show itself.
    for _ in 0..<25 where (await saves(of: left)) < 2 { try await Task.sleep(for: .milliseconds(20)) }

    #expect(await saves(of: left) == 1)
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

  /// How many times the server took the answer.
  private func saves(of left: Left) async -> Int {
    await server.quizSaves.count { $0.question == left.question && $0.answer == left.answer }
  }
}
