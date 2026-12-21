import Foundation
import StudentAPI
import Testing

@testable import StudentApp

/// Reflect on Feedback, as the web page has it (s/reflect.ts, shared/student-view.ts planFor), in Demo Mode's class:
/// Cece asked about Energy Transfer and was answered, made a plan on the KMT lab, and has Cell Microscope Lab to
/// reflect on.
@MainActor @Suite struct ReflectFeedbackTests {
  private let server = FakeServer(), store = FakeStore()

  private func signIn() async throws -> Session {
    let session = Session(live: server, store: store)
    let entry = CardEntry(adding: false)
    entry.typed = "P3R8WDK4"
    await entry.open(session)
    entry.birthday = DemoServer.birthday.date
    await entry.confirm(session)
    _ = try #require(session.page)
    return session
  }
  private func piece(_ session: Session, _ title: String) throws -> Piece {
    try #require(session.page?.pieces.first { $0.title == title })
  }

  @Test func onlyWorkThatCameBackCanTakeAReflection() async throws {
    let session = try await signIn()
    let page = try #require(session.page)
    #expect(page.reflectOn)
    #expect(page.canReflect(try piece(session, "Cell Microscope Lab")))
    #expect(!page.canReflect(try piece(session, "Science Fair Proposal")))
    #expect(Reflecting.buttonTitle(try piece(session, "Cell Microscope Lab").reflection) == "Reflect on Feedback")
    #expect(
      Reflecting.buttonTitle(try piece(session, "Energy Transfer Investigation").reflection) == "Your Teacher Answered")
    #expect(Reflecting.buttonTitle(try piece(session, "KMT & States of Matter Lab").reflection) == "Your Reflection")
  }

  @Test func aPlanIsSentAndGoesOnTheNextPieceToDo() async throws {
    let session = try await signIn()
    let lab = try piece(session, "Cell Microscope Lab")
    // The plan from the KMT lab sits on the piece due soonest after it was made.
    #expect(try piece(session, "Data Patterns Quick Check").plan?.from == "KMT & States of Matter Lab")

    let model = Reflecting(piece: lab.id, session: session)
    #expect(model.step == .form && !model.ready)
    model.sense = .yes
    model.start(.plan, with: "I’ll practise ")
    model.set(.plan, model.text(.plan) + "labelling every part.")
    #expect(model.ready)
    await model.send()

    #expect(await server.reflectionsSent.map(\.plan) == ["I’ll practise labelling every part."])
    #expect(await server.reflectionsSent.first?.went_well == nil)
    #expect(model.step == .sent && model.kept?.plan == "I’ll practise labelling every part.")
    // Where it goes depends on the day it was sent, and the sample's days move with today's: it is placed as if sent
    // yesterday, when Data Patterns, due today, was next.
    let yesterday = Day.today.adding(-1).iso
    let sent = LastPlan(assessment_id: lab.id, plan: model.kept?.plan, sent_at: yesterday + "T20:00:00Z")
    let next = ClassPage.plan(sent, try #require(session.page).pieces)
    let titles = try #require(session.page).pieces.filter { $0.id == next?.piece }.map(\.title)
    #expect(titles == ["Data Patterns Quick Check"])
    #expect(next?.from == "Cell Microscope Lab")
  }

  @Test func aStudentStillNotSureAsksOnceMore() async throws {
    let session = try await signIn()
    let energy = try piece(session, "Energy Transfer Investigation")
    let model = Reflecting(piece: energy.id, session: session)
    #expect(model.step == .answer)
    model.asking = true
    model.set(.follow, "Is heat always lost?")
    await model.reply(.notSure)
    #expect(await server.repliesSent.map(\.follow_up) == ["Is heat always lost?"])
    #expect(model.kept?.sense_now == "not_sure" && model.kept?.follow_up == "Is heat always lost?" && !model.asking)

    // A second question is the server's to refuse; the app asks no more.
    model.asking = true
    model.set(.follow, "And again?")
    await model.reply(.notSure)
    #expect(await server.repliesSent.count == 1)
  }

  @Test func aRefusalIsSaidInPlainWords() async throws {
    let session = try await signIn()
    let model = Reflecting(piece: try piece(session, "Cell Microscope Lab").id, session: session)
    await server.refuse("reflect", "reflect_off")
    model.sense = .notSure
    model.set(.question, "What does focusing mean?")
    await model.send()
    #expect(model.message == "Reflect on Feedback is turned off for this class now." && model.step == .form)
  }
}
