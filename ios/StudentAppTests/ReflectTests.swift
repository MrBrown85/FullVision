import Foundation
import StudentAPI
import Testing

@testable import StudentApp

@MainActor @Suite struct ReflectTests {
  private let server = FakeServer(), store = FakeStore()
  private let drafts = Drafts(folder: .temporaryDirectory.appending(path: UUID().uuidString))

  private func signIn() async -> Session {
    let session = Session(
      live: server, store: store, drafts: drafts, device: UserDefaults(suiteName: UUID().uuidString)!)
    let entry = CardEntry(adding: false)
    entry.typed = "P3R8WDK4"
    await entry.open(session)
    entry.birthday = DemoServer.birthday.date
    await entry.confirm(session)
    await session.reflections?.read()
    return session
  }
  /// The sample reflection at `row`, open to answer.
  private func start(_ row: Int, _ session: Session) async throws -> Answering {
    let reflections = try #require(session.reflections)
    await reflections.start(try #require(reflections.list)[row], course: "Science 8")
    return try #require(reflections.answering)
  }
  private func question(_ kind: String, _ id: String = "q", _ options: QuestionOptions? = nil, cores: [String] = [])
    -> Question
  {
    Question(id: id, kind: kind, prompt: id, options: options, core_ids: cores)
  }
  /// Every starred question of the teacher-built sample, and one more.
  private func fill(_ answering: Answering) {
    let questions = answering.parts[0].questions
    answering.set(.text(" Cells "), for: questions[0])
    answering.set(.rating(4), for: questions[1])
    answering.set(.choice([], other: "labs "), for: questions[2])
  }

  @Test func theTabCountsWhatIsOpen() async throws {
    let reflections = try #require(await signIn().reflections)
    #expect(
      reflections.openCount == 2 && reflections.rows("sent").count == 1 && reflections.rows("not_open_yet").count == 1)
  }

  @Test func aStarredQuestionComesFirstThenItIsSentOnce() async throws {
    let session = await signIn()
    let answering = try await start(1, session)
    #expect(answering.step == .asking && answering.count == (0, 6))
    await answering.send()
    #expect(answering.message?.contains("star") == true && answering.bringUp == answering.parts[0].questions[0].id)
    #expect(await server.answers.isEmpty)
    fill(answering)
    #expect(answering.message == nil && answering.count == (3, 6))
    await answering.send()
    let sent = try #require(await server.answers.first)
    let questions = answering.parts[0].questions
    // Typed the same as a choice, it is that choice.
    #expect(
      sent == [
        questions[0].id: .text("Cells"), questions[1].id: .rating(4), questions[2].id: .choice(["Labs"], other: nil),
      ])
    #expect(
      answering.step == .sent && session.reflections?.openCount == 1 && session.reflections?.rows("sent").count == 2)
    #expect(drafts.isEmpty)
  }

  @Test func aLostAnswerKeepsWhatWasTypedAndASecondTryThatLandedIsSent() async throws {
    let session = await signIn()
    let answering = try await start(1, session)
    fill(answering)
    await server.refuse("answer", "network")
    await answering.send()
    #expect(answering.step == .asking && answering.message?.hasSuffix("Your answers are still here.") == true)
    // The app closed, and opened again.
    let again = Session(live: server, store: store, drafts: drafts)
    await again.resume()
    await again.reflections?.read()
    let back = try await start(1, again)
    #expect(back.answers == answering.answers && back.count.done == 3)
    await server.refuse("answer", "already_sent")
    await back.send()
    #expect(back.step == .sent && again.reflections?.openCount == 1 && drafts.isEmpty)
  }

  @Test func draftsGoAtSignOutAndWhenItIsNoLongerOpen() async throws {
    let session = await signIn()
    let answering = try await start(1, session)
    fill(answering)
    answering.keep()
    #expect(!drafts.isEmpty && session.reflections?.started == [answering.id])
    await server.setReflections([])
    await session.reflections?.read()
    #expect(drafts.isEmpty)
    fill(answering)
    answering.keep()
    session.signOut()
    answering.keep()
    #expect(drafts.isEmpty)
  }

  @Test func oneThatClosedSaysSoAndOnlyASessionThatIsOverSignsOut() async throws {
    let session = await signIn()
    await server.refuse("form", "closed")
    let answering = try await start(0, session)
    #expect(answering.step == .refused("These questions are closed now. Ask your teacher if you still need to answer."))
    #expect(session.page != nil)
    await server.refuse("form", "signed_out")
    await answering.open()
    #expect(session.page == nil && session.reflections == nil)
  }

  @Test func aListThatDidNotComeSaysSoAndAnOldOneStays() async throws {
    await server.refuse("forms", "network")
    let reflections = try #require(await signIn().reflections)
    #expect(reflections.list == nil && reflections.failed)
    await server.refuse("forms", nil)
    await reflections.read()
    await server.refuse("forms", "network")
    await reflections.read()
    #expect(reflections.list?.count == 4 && !reflections.failed)
  }

  @Test func withNoGoalWrittenItsQuestionsAreNotAsked() async throws {
    let goal = ReflectionPart(
      id: "p", kind: "goal_checkin", title: "Goal",
      questions: [
        question("goal_status"), question("text", "next"), question("core_pick", "pick"), question("text", "mine"),
      ])
    await server.setQuestions([goal])
    let answering = try await start(0, await signIn())
    #expect(answering.questions(goal).map(\.id) == ["pick", "mine"] && answering.count.all == 2)
    await server.setQuestions([])
    let sample = try await start(0, await signIn())
    #expect(sample.step == .refused(Refusal().words))
  }

  @Test func aTeachersOwnWordsStayAndAReadyMadePromptNamesTheClass() async throws {
    let answering = try await start(0, await signIn())
    let asks = Question(id: "q", kind: "text", prompt: "What helps in this class?")
    let part = { ReflectionPart(id: "p", kind: $0, title: "", questions: []) }
    #expect(answering.prompt(asks, in: part("about_me")) == "What helps in Science 8?")
    #expect(answering.prompt(asks, in: part("custom")) == "What helps in this class?")
  }

  @Test func anAnswerHoldsOnlyWhatItsQuestionTakesNow() {
    let one = question("choice", "q", .init(choices: ["Labs", "Notes"], multiple: false, other: true))
    #expect(
      one.clean(.choice(["Gone"], other: nil)) == nil
        && one.clean(.choice(["Labs"], other: "Music")) == .choice([], other: "Music"))
    #expect(one.clean(.choice([], other: "  ")) == nil)
    let many = question("choice", "q", .init(choices: ["Labs", "Notes"]))
    #expect(many.clean(.choice(["Notes", "Labs"], other: "Music")) == .choice(["Notes", "Labs"], other: nil))
    let rating = question("rating")
    #expect(rating.isDone(.rating(5)) && !rating.isDone(.rating(6)))
    let order = question("ranking", "q", .init(choices: ["a", "b", "c"]))
    #expect(order.clean(nil) == nil && order.clean(.ranking(["c", "gone"])) == .ranking(["c", "a", "b"]))
    let likert = question("likert", "q", .init(choices: ["Never", "Always"], statements: ["I asked", "I checked"]))
    #expect(likert.clean(.likert(["I asked": "Never", "gone": "Never"])) == .likert(["I asked": "Never"]))
    #expect(
      !likert.isDone(.likert(["I asked": "Never"]))
        && likert.isDone(.likert(["I asked": "Never", "I checked": "Always"])))
    let scale = question("scale4", "q", cores: ["PAR"])
    #expect(scale.clean(.scale(["PAR": 3, "COM": 2], why: ["PAR": " "])) == .scale(["PAR": 3], why: [:]))
    #expect(question("short_set", "q", .init(labels: ["A", "B"])).clean(.boxes([" ", ""])) == nil)
    #expect(
      question("text").clean(.text(String(repeating: "é", count: 2500))) == .text(String(repeating: "é", count: 2000)))
    #expect(question("section").clean(.text("x")) == nil)
  }
}
