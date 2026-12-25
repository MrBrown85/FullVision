import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Each kind of question made on the Mac's form, saved, and opened again (docs/plans/quizzes-parity.md, D to G and I).
@MainActor @Suite(.inTime)
struct QuizKindsTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  /// Another question of this kind, open.
  private func add(to maker: QuizMaker, _ kind: String, _ prompt: String) async throws -> Rules.QuestionEdit {
    let count = maker.shown?.rows.count ?? 0
    maker.list(.add, kind)
    try await until { maker.shown?.rows.count == count + 1 && maker.shown?.question?.kind.rawValue == kind }
    maker.did(.prompt, prompt)
    return try #require(maker.shown?.question)
  }

  private func marksItself(_ maker: QuizMaker) async throws {
    maker.did(.prompt, "What melts?")
    maker.did(.kind, "true_false")
    maker.did(.isTrue, false)

    let number = try await add(to: maker, "number", "How long?")
    #expect(number.numeric.missingUnit == "assess", "Missing Unit starts on To Assess.")
    maker.did(.numberAnswer, "2.5")
    maker.did(.numberWithin, "0.1")
    maker.did(.numberUnit, "cm")
    maker.did(.needsUnit, true)
    maker.did(.missingUnit, "wrong")

    let short = try await add(to: maker, "short", "Name a gas.")
    #expect(short.others == "assess", "Other Answers starts on To Assess.")
    maker.did(.answerText, "Oxygen", at: "0")
    maker.did(.others, "wrong")

    _ = try await add(to: maker, "blanks", "Fill it in.")
    maker.did(.sentence, "Ice is [solid] water.")
    try await until { maker.shown?.question?.blanks.count == 1 }
    maker.did(.also, "frozen, hard", at: try #require(maker.shown?.question?.blanks.first).id)
    maker.did(.hasBank, true)
  }

  private func matchOrderAndText(_ maker: QuizMaker) async throws {
    let match = try await add(to: maker, "match", "Match them.")
    #expect(match.isEach, "Scoring starts on Each Pair.")
    for (at, pair) in match.pairs.enumerated() {
      maker.did(.pairPrompt, "Prompt \(at)", at: pair.id)
      maker.did(.pairMatch, "Match \(at)", at: pair.id)
    }
    maker.did(.isEach, false)

    let order = try await add(to: maker, "order", "Put them in order.")
    #expect(order.isPartial, "Scoring starts on Partial Credit.")
    for (at, item) in order.choices.enumerated() { maker.did(.choiceText, "Step \(at)", at: item.id) }
    maker.did(.choiceMove, "1", at: try #require(order.choices.first).id)
    maker.did(.isPartial, false)

    let text = try await add(to: maker, "text", "Say why.")
    #expect(text.isLong, "Long Answer starts on.")
    maker.did(.isLong, false)
  }

  // B13, D9, D10, D11, E3, E7, F4, F6, F8, G1, I5, I6: each kind of question, and the settings, saved as a draft and
  // opened again as they were made.
  @Test func everyKindOpensAgainAsItWasMade() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    desk.makeQuiz()
    try await until { desk.making?.shown.hasQuiz == true }
    let form = try #require(desk.making)
    let maker = form.quiz
    try await until {
      await maker.read()
      return maker.shown?.question != nil
    }
    form.did(.category, try #require(form.shown.categories.last).id)
    // By competencies it would need one chosen.
    form.score(by: "points")
    try await marksItself(maker)
    try await matchOrderAndText(maker)
    maker.set(.tries, "2")
    maker.set(.counts, "latest")
    maker.set(.shufflesQuestions, false)
    // Save is pressed before any of these has been answered.
    try await QuizMakingTests.save(form, .draft, isFirst: true)

    let id = try #require(desk.newest)
    let opened = try await QuizMakingTests.edit(id, desk)
    #expect(opened.shown.isDraft)
    let again = opened.quiz
    let settings = try #require(again.shown?.side?.settings)
    #expect(settings.tries == "2" && settings.counts == "latest" && !settings.shufflesQuestions)
    var made: [Rules.QuestionEdit] = []
    for row in try #require(again.shown).rows {
      again.list(.open, row.key)
      try await until { again.shown?.question?.key == row.key }
      made.append(try #require(again.shown?.question))
    }
    check(made)
  }

  private func check(_ made: [Rules.QuestionEdit]) {
    #expect(made.map(\.kind) == [.trueFalse, .number, .short, .blanks, .match, .order, .text])
    #expect(made[0].isTrue == "no")
    let unit = made[1].numeric
    #expect(unit.answer == "2.5" && unit.within == "0.1" && unit.unit == "cm")
    #expect(unit.needsUnit && unit.missingUnit == "wrong")
    #expect(made[2].answers.map(\.text) == ["Oxygen"] && made[2].others == "wrong")
    #expect(made[3].blanks.map(\.also) == ["frozen, hard"] && made[3].hasBank)
    #expect(made[4].pairs.map(\.match) == made[4].pairs.indices.map { "Match \($0)" })
    #expect(!made[4].isEach && !made[5].isPartial)
    #expect(made[5].choices.prefix(2).map(\.text) == ["Step 1", "Step 0"])
    #expect(!made[6].isLong)
  }
}
