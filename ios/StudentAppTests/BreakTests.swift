import Foundation
import FullVisionKit
import StudentAPI
import Testing

@testable import StudentApp

/// What a student trying to break the app does. Each says what should happen.
@MainActor @Suite struct BreakTests {
  private let me = SignedIn(token: "t", enrollment: "e")
  /// The server's way of counting: [...text].length.
  private func size(_ text: String) -> Int { text.unicodeScalars.count }

  private func signIn(_ server: FakeServer) async throws -> (Session, Quizzes, Piece) {
    let session = Session(
      live: server, store: FakeStore(), drafts: Drafts(folder: .temporaryDirectory.appending(path: UUID().uuidString)),
      quizWaiting: Drafts(folder: .temporaryDirectory.appending(path: UUID().uuidString)),
      device: UserDefaults(suiteName: UUID().uuidString)!)
    let entry = CardEntry(adding: false)
    entry.typed = "P3R8WDK4"
    await entry.open(session)
    entry.birthday = DemoServer.birthday.date
    await entry.confirm(session)
    let quizzes = try #require(session.quizzes)
    await quizzes.read()
    return (session, quizzes, try #require(session.page?.piece(try DemoClass.quiz().aid)))
  }

  /// The server refuses an answer: the student is told which question isn't saved, and Send waits until it is changed.
  @Test func aRefusedAnswerIsNotSaidToBeSaved() async throws {
    let server = FakeServer()
    let (_, quizzes, piece) = try await signIn(server)
    quizzes.take(piece, line: "")
    let quiz = try #require(quizzes.open)
    try await until { quiz.mode != .loading }
    if quiz.mode == .resume { quiz.carryOn() }
    let at = try #require(quiz.questions.firstIndex { [.short, .text].contains($0.kind) })
    let q = quiz.questions[at]
    await server.refuse("quiz-save", "bad_answer")
    quiz.set(.string("refused"), for: q, quick: true)
    try await until { quiz.saving == .refused }
    #expect(quiz.notSaved == [at + 1])
    #expect(quiz.savedLine(demo: false).contains("was not saved"))
    await server.refuse("quiz-save", nil)
    await quiz.send()
    #expect(quiz.mode == .take)
    #expect(quiz.message?.contains("Question \(at + 1)") == true)
    quiz.set(.string("changed"), for: q, quick: true)
    try await until { quiz.saving != .refused && quiz.saving != .saving }
    #expect(quiz.notSaved.isEmpty)
  }

  /// A Short Answer stops at 200 characters, as the server counts them; a long answer at 5,000.
  @Test func quizBoxesStopWhereTheServerStops() {
    let family = String(repeating: "👨‍👩‍👧‍👦", count: 100)
    #expect(size(family.fitting(200)) <= 200)
    #expect(family.fitting(200).unicodeScalars.count % 7 == 0, "An emoji family is never cut in two")
    #expect("short".fitting(200) == "short")
  }

  @Test func boxesStopWhereTheServerStops() async throws {
    let punjabi = String(repeating: "ਮੈਨੂੰ ਸਿੱਖਿਆ ", count: 200), family = String(repeating: "👨‍👩‍👧‍👦", count: 1000)
    let session = Session(live: FakeServer(), store: FakeStore())
    for text in [punjabi, family] {
      let model = Reflecting(piece: "p", session: session)
      model.set(.plan, text)
      #expect(size(model.text(.plan)) <= 1000)
      let handIn = HandIn(
        piece: "p", title: "t", way: .new, writes: false, server: FakeServer(), me: me, outbox: nil, ended: { _ in },
        changed: {})
      handIn.note = text
      #expect(size(handIn.note) <= 1000)
    }
  }

  /// Reflect's boxes hold no more than is sent: a long answer stops at 2,000, not cut silently when it goes.
  @Test func aReflectAnswerStopsAtWhatIsSent() {
    let question = Question(id: "q", kind: "text", prompt: "What?")
    #expect(question.fitted(.text(String(repeating: "a", count: 2226))) == .text(String(repeating: "a", count: 2000)))
  }

  /// Going back to read the feedback again keeps the question being typed.
  @Test func goingBackKeepsAReflection() {
    let session = Session(live: FakeServer(), store: FakeStore())
    session.reflecting("p").set(.question, "What does link evidence mean?")
    #expect(session.reflecting("p").text(.question) == "What does link evidence mean?")
  }

  /// A fraction typed on a Punjabi, Hindi, Arabic or full-width keyboard is read, and nothing crashes.
  @Test(arguments: ["੩/੪", "३/४", "٣/٤", "３/４", "੦ ੩/੪"])
  func otherAlphabetsDigits(_ typed: String) throws {
    let read = try #require(QuizNumber.read(typed, unitOK: false, fractions: true))
    #expect(read.value == 0.75)
    #expect(QuizNumber.plain("１２") == 12)
    #expect(QuizNumber.read("3²", unitOK: false, fractions: true) == nil)
  }

  /// A student types without stopping while each save takes a while (slow school Wi-Fi): their own draft must not come
  /// back as another device's.
  @Test func typingOnSlowWifiIsNotTwoDevices() async throws {
    let server = FakeServer()
    await server.answerSlowly(200)
    await server.setDraft(Draft(body: WritingBody(plain: "Start"), rev: 1))
    let writing = Writing(
      server: server, me: me, piece: "p", revising: false, idle: .milliseconds(15), longest: .milliseconds(50))
    await writing.open()
    for at in 0..<150 {
      writing.text += " word\(at)"
      try await Task.sleep(for: .milliseconds(10))
      #expect(writing.other == nil, "Offered as another device's draft at key \(at)")
      if writing.other != nil { break }
    }
  }

  /// Demo Mode always shows Work to Revise, and still has The Conscription Crisis to record.
  @Test func demoModeHasSomethingToRecord() throws {
    for grading in [DemoClass.Grading.proficiency, .both] {
      let first = try #require(try DemoClass.replies(grading, revising: true).first)
      #expect(first.assessments.contains { $0.id == DemoClass.recordingPiece })
      #expect(first.assessments.count(where: { $0.id == DemoClass.recordingPiece }) == 1)
      let page = try #require(try DemoClass.pages(grading, revising: true).first)
      #expect((page.toDo + page.comingUp).contains { $0.id == DemoClass.recordingPiece })
    }
  }
}
