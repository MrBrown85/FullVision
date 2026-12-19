import Foundation
import StudentAPI
import Testing

@testable import StudentApp

/// A quiz's rules, as the web page's (s/quiz-model.ts, shared/quiz-number.ts), and taking the sample in Demo Mode's class.
@MainActor @Suite struct QuizTests {
  private let server = FakeServer(), store = FakeStore()
  private let waiting = Drafts(folder: .temporaryDirectory.appending(path: UUID().uuidString))

  private func signIn() async throws -> (Session, Quizzes, Piece) {
    let session = Session(
      live: server, store: store, drafts: Drafts(folder: .temporaryDirectory.appending(path: UUID().uuidString)),
      quizWaiting: waiting, device: UserDefaults(suiteName: UUID().uuidString)!)
    let entry = CardEntry(adding: false)
    entry.typed = "P3R8WDK4"
    await entry.open(session)
    entry.birthday = DemoServer.birthday.date
    await entry.confirm(session)
    let quizzes = try #require(session.quizzes)
    await quizzes.read()
    let aid = try DemoClass.quiz().aid
    return (session, quizzes, try #require(session.page?.piece(aid)))
  }
  private func open(_ quizzes: Quizzes, _ piece: Piece) async throws -> TakingQuiz {
    quizzes.take(piece, line: "")
    let quiz = try #require(quizzes.open)
    try await until { quiz.mode != .loading }
    return quiz
  }
  /// Waits until `done` is true, up to 10 s. A save lands after a timer and a reply, and GitHub's simulator can be
  /// hundreds of times slower than this Mac's, so a test waits for what it checks, never for a set time.
  private func until(_ done: () async -> Bool) async throws {
    for _ in 0..<500 where !(await done()) { try await Task.sleep(for: .milliseconds(20)) }
  }
  private func question(_ kind: String, _ body: QuizBody? = nil, choices: Int = 0) -> QuizItemQuestion {
    let list = (0..<choices).map { QuizChoice(id: "c\($0)", text: "Choice \($0)") }
    return QuizItemQuestion(
      id: "q", number: 1, kind: kind, prompt: "Which?", points: 1, multiple: kind == "choice",
      choices: choices > 0 ? list : nil,
      body: body, passage: nil, picture: nil)!
  }

  // MARK: The rules

  @Test func aNumberIsReadAsTheWebReadsIt() {
    let fractions = question("number", QuizBody(unit: "cm", fractions: true))
    #expect(fractions.read("2 1/4 cm")?.value == 2.25 && fractions.read("-3/4")?.fraction == true)
    #expect(fractions.readBack("2 1/4") == "= 2.25" && fractions.readBack("two") == "Not a Number")
    #expect(fractions.typedValue("2 1/4") == .string("2 1/4") && fractions.typedValue("x") == nil)
    let plain = question("number", QuizBody(unit: "cm"))
    #expect(plain.read("3/4") == nil && plain.read("4 cm")?.unit == "cm" && plain.read("4 5cm") == nil)
    let bare = question("number")
    #expect(
      bare.typedValue("3,5") == .number(3.5) && bare.typedValue("1e3") == .number(1000)
        && bare.typedValue("3 cm") == nil)
    #expect(bare.readBack("abc") == "Type a number, like 3.5." && bare.words(.number(2.5)) == "2.5")
  }

  @Test func eachKindKeepsOnlyARealAnswer() {
    let choice = question("choice", choices: 3)
    #expect(choice.kept(.array([.string("c1"), .string("x"), .string("c1")])) == .array([.string("c1")]))
    #expect(
      choice.kept(.array([])) == nil && choice.words(.array([.string("c2"), .string("c0")])) == "Choice 2, Choice 0")
    let order = question("order", choices: 3)
    #expect(order.kept(.array([.string("c2"), .string("c0")])) == nil)
    #expect(order.words(.array(["c2", "c0", "c1"].map(JSON.string))) == "1. Choice 2; 2. Choice 0; 3. Choice 1")
    let blanks = question(
      "blanks", QuizBody(parts: [.case1("Plants make "), .QuizBlank(.init(id: "b1")), .QuizBlank(.init(id: "b2"))]))
    #expect(
      blanks.kept(.object(["b1": .string("  ")])) == nil && blanks.words(.object(["b2": .string("food")])) == "— / food"
    )
    let items = [QuizItem(id: "i1", text: "Nucleus"), QuizItem(id: "i2", text: "Wall")]
    let match = question("match", QuizBody(items: items), choices: 2)
    #expect(match.words(.object(["i1": .string("c1")])) == "Nucleus → Choice 1; Wall → —")
    #expect(
      question("short").kept(.string(" \u{00A0}")) == nil && question("true_false").words(.bool(false)) == "False")
  }

  @Test func aPassagesQuestionsStayTogether() {
    let shown = keepingPassages(["a", "p1", "b", "p2", "c"]) { $0.hasPrefix("p") ? "passage" : nil }
    #expect(shown == ["a", "p1", "p2", "b", "c"])
  }

  @Test func whatComesBackShowsOnlyWhatTheQuizShows() throws {
    let json = #"""
      {"ok":true,"returned":true,"shows":"right","total":{"earned":1.5,"possible":3},"questions":[
        {"id":"q1","number":1,"kind":"true_false","prompt":"Sky is blue","points":1,"multiple":false,"choices":null,
         "your_answer":true,"result":"right","answer":true,"why":"Look up."},
        {"id":"q2","number":2,"kind":"text","prompt":"Explain","points":2,"multiple":false,"choices":null,
         "body":{"long":true,"levels":["One","Two","Three","Four"]},"your_answer":"Because","result":"partly","level":3,
         "note":"Say more."}]}
      """#
    let back = try #require(QuizBack(JSONDecoder().decode(QuizResultReply.self, from: Data(json.utf8))))
    #expect(back.total?.earned == 1.5 && back.firstMissed == 2)
    #expect(back.questions[0].answer == nil && back.questions[0].why.isEmpty && back.questions[1].level == 3)
    #expect(
      back.questions[1].note == "Say more." && back.questions[0].question.words(back.questions[0].yours) == "True")
  }

  @Test func wrongAnswersAreFixedAndSentOnce() async throws {
    let json = #"""
      {"ok":true,"returned":true,"shows":"right","questions":[
        {"id":"q1","number":1,"kind":"true_false","prompt":"Sky is green","points":1,"multiple":false,"choices":null,
         "your_answer":true,"result":"wrong","can_fix":true},
        {"id":"q2","number":2,"kind":"text","prompt":"Explain","points":2,"multiple":false,"choices":null,
         "your_answer":"No","result":"wrong","can_fix":true}],
       "corrections":{"back":"half","sent":false,"closed":false}}
      """#
    let back = try #require(QuizBack(JSONDecoder().decode(QuizResultReply.self, from: Data(json.utf8))))
    // Long answers aren't fixed on the page.
    #expect(back.toFix == 1 && back.questions[1].canFix == false)
    let (_, quizzes, piece) = try await signIn()
    let quiz = TakingQuiz(id: piece.id, title: piece.title, line: "", back: back, in: quizzes)
    let drafts = FixDrafts()
    drafts.answers["q1"] = .bool(false)
    drafts.why["q1"] = "  I misread it. "
    let fixes = drafts.fixes(back)
    #expect(fixes == [QuizFixing(question_id: "q1", answer: .bool(false), why: "I misread it.")])

    await server.refuseFixes(Refusal(code: "bad_answer", question: "q1"))
    #expect(await quizzes.sendFixes(quiz, fixes) == "Check your fix for Question 1, then press Send Fixes again.")
    #expect(quiz.back?.fixesSent == false)
    await server.refuseFixes(nil)
    #expect(await quizzes.sendFixes(quiz, fixes) == nil)
    #expect(await server.fixed == fixes)
    #expect(quiz.back?.fixesSent == true && quiz.back?.toFix == 0)
    #expect(quiz.back?.questions[0].fix?.answer == .bool(false) && quiz.back?.questions[0].fix?.why == "I misread it.")
  }

  // MARK: Taking the sample

  @Test func anAnswerIsSavedOnceAfterAPauseThenSentAndTriedAgain() async throws {
    let (session, quizzes, piece) = try await signIn()
    #expect(quizzes.offer(piece) == .start)
    let quiz = try await open(quizzes, piece)
    #expect(quiz.mode == .take && quiz.count.all == 13 && quiz.tries == 2)
    let words = try #require(quiz.questions.first { $0.kind == .short })
    for typed in ["c", "cm", "cm "] { quiz.set(.string(typed), for: words) }
    try await until { await !server.quizSaves.isEmpty }
    let saved = await server.quizSaves
    #expect(saved.count == 1 && saved.first?.answer == .string("cm ") && saved.first?.version == 1)
    #expect(quizzes.offer(piece) == .carryOn && quiz.count.done == 1)
    quiz.askToSend()
    #expect(quiz.mode == .check && quiz.count.unanswered.count == 12)
    await quiz.send()
    #expect(quiz.mode == .sent && quiz.canTryAgain && quiz.triesLeft == 1 && quizzes.offer(piece) == .tryAgain)
    await quiz.tryAgainQuiz()
    #expect(quiz.mode == .take && quiz.count.done == 0 && quiz.tryNumber == 2)
    #expect(session.page != nil)
  }

  @Test func anAnswerThatDidNotLandIsKeptOnTheDeviceUntilItDoes() async throws {
    let (session, quizzes, piece) = try await signIn()
    let quiz = try await open(quizzes, piece)
    await server.refuse("quiz-save", "network")
    let truth = try #require(quiz.questions.first { $0.kind == .trueFalse })
    quiz.set(.bool(true), for: truth, quick: true)
    try await until { quiz.saving == .offline }
    #expect(!waiting.isEmpty && quiz.saving == .offline && quizzes.isWaiting)
    #expect(quiz.savedLine(demo: false) == "Saved on this phone. It’ll send when you’re back online.")
    await server.refuse("quiz-save", nil)
    quiz.tryAgain()
    try await until { waiting.isEmpty && !quizzes.isWaiting }
    let last = await server.quizSaves.last
    #expect(waiting.isEmpty && !quizzes.isWaiting && last?.answer == .bool(true))
    // Sending waits for nothing; a sign-out lets go of what never landed.
    await server.refuse("quiz-save", "network")
    quiz.set(.bool(false), for: truth, quick: true)
    try await until { quiz.saving == .offline }
    #expect(!waiting.isEmpty)
    session.signOut()
    #expect(waiting.isEmpty)
  }

  @Test func aQuizSentOnAnotherPhoneStopsSavingAndSaysSo() async throws {
    let (_, quizzes, piece) = try await signIn()
    let quiz = try await open(quizzes, piece)
    _ = try await server.quizSend(piece.id, SignedIn(token: "t", enrollment: "e"))
    let truth = try #require(quiz.questions.first { $0.kind == .trueFalse })
    quiz.set(.bool(true), for: truth, quick: true)
    try await until { quiz.mode == .sent }
    #expect(quiz.mode == .sent && quiz.message == "This quiz was sent on another phone." && waiting.isEmpty)
  }
}
