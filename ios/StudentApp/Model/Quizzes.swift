import Foundation
import Observation
import StudentAPI
import UIKit

/// The open class's quizzes (s/quiz.ts): which pieces are quizzes and what each card's button says, the quiz open, and
/// what came back. Nothing of a quiz is kept on the device but answers still waiting to be saved.
@MainActor @Observable
final class Quizzes {
  /// What a quiz's card offers.
  enum Offer: Equatable { case start, carryOn, tryAgain, see, closed, opens(Day) }

  /// nil until the server says; a class whose list did not come offers no quiz.
  private(set) var items: [String: QuizListRow]?
  private(set) var back: [String: QuizBack] = [:]
  var open: TakingQuiz?
  /// The pieces whose grade is back, from the page: their returned view is asked for once.
  var returned: [String] = [] { didSet { Task { await askBack() } } }

  @ObservationIgnored let server: any StudentServer
  @ObservationIgnored let me: SignedIn
  /// nil in Demo Mode, which keeps nothing on the device.
  @ObservationIgnored private(set) var waiting: Drafts?
  @ObservationIgnored private let ended: (Refusal) -> Void
  /// What this app has seen of a quiz: "sent", "part" or "none" (closed with nothing of theirs).
  @ObservationIgnored private var known: [String: String] = [:]
  /// Every quiz opened this visit: one closed may still be saving.
  @ObservationIgnored private var taken: [String: TakingQuiz] = [:]
  @ObservationIgnored private var asked: Set<String> = []
  @ObservationIgnored private var pictures: [String: Picture] = [:]
  /// Quizzes not open whose kept answers are on their way by themselves (pickUp): one sender each, stopped with the rest.
  @ObservationIgnored private var going: [String: (saver: QuizSaver, done: Task<Void, Never>)] = [:]
  /// Something waits to be saved, so Sign Out says so.
  private(set) var isWaiting = false

  struct Picture: Sendable {
    let image: UIImage?
    let words: String
  }

  init(server: any StudentServer, me: SignedIn, waiting: Drafts?, ended: @escaping (Refusal) -> Void) {
    (self.server, self.me, self.waiting, self.ended) = (server, me, waiting, ended)
  }

  /// The class's quizzes as the server has them, asked with every read of its page. It answered, so there is a
  /// connection: answers still kept on the phone go now.
  func read() async {
    do throws(Refusal) {
      let reply = try await server.quizList(me)
      items = Dictionary(reply.quizzes.map { ($0.assessment_id, $0) }) { a, _ in a }
      pickUp()
      await askBack()
    } catch {
      _ = end(error)
    }
  }

  /// Signed out, or another class: nothing more is saved, and what waited is let go.
  func stop() {
    for quiz in taken.values { quiz.stop() }
    for one in going.values { one.saver.stop() }
    (taken, open, waiting, going) = ([:], nil, nil, [:])
  }

  func end(_ refusal: Refusal) -> Bool {
    guard ["signed_out", "card_stopped", "card_expired"].contains(refusal.code) else { return false }
    stop()
    ended(refusal)
    return true
  }

  // MARK: A card

  /// What the card of a piece still to do offers, or nil when it is no quiz (s/quiz.ts, quizMarks).
  func offer(_ piece: Piece) -> Offer? {
    guard let it = items?[piece.id], [.toDo, .missing].contains(piece.stand) else { return nil }
    if let opens = Day(it.opens_on) { return .opens(opens) }
    let more = it.tries_left.map { $0 > 0 } ?? true
    if !it.can_answer, it.closed || it.has_open_try { return known[piece.id] == "none" ? .closed : .see }
    if it.has_open_try { return .carryOn }
    if !it.can_answer { return .see }
    if known[piece.id] == "sent" { return more ? .tryAgain : .see }
    return .start
  }

  func take(_ piece: Piece, line: String) {
    let quiz = taken[piece.id] ?? TakingQuiz(id: piece.id, title: piece.title, line: line, in: self)
    taken[piece.id] = quiz
    open = quiz
    if quiz.mode != .take, quiz.mode != .check { Task { await quiz.load() } }
  }

  /// View Quiz, once it is back.
  func showBack(_ piece: Piece, line: String) {
    guard let got = back[piece.id] else { return }
    open = TakingQuiz(id: piece.id, title: piece.title, line: line, back: got, in: self)
  }

  /// The list brought up to date by what this app did, so the card's words follow without asking again.
  func remember(_ quiz: TakingQuiz, sent: Bool) {
    let n = quiz.count
    known[quiz.id] = sent ? "sent" : n.done > 0 ? "part" : quiz.tryNumber == 0 && quiz.closed ? "none" : known[quiz.id]
    guard var it = items?[quiz.id] else { return }
    it.has_open_try = !sent && quiz.tryNumber > 0 && quiz.mode != .closed
    it.tries_left = quiz.triesLeft
    it.closed = quiz.closed
    it.can_answer = quiz.mode == .take || quiz.mode == .resume || quiz.mode == .check || quiz.canTryAgain
    items?[quiz.id] = it
  }

  func changedWaiting() { isWaiting = taken.values.contains { $0.isWaiting } }

  /// Back online, or the app came back.
  func tryAgain() { for quiz in taken.values { quiz.tryAgain() } }

  // MARK: Answers kept on the phone

  /// Answers an earlier visit kept, for quizzes not open now, go to the server by themselves, a sender to each quiz
  /// (QuizSaver.pickUp). A quiz that is open or opening sends its own, so its answers are left to it. Only where the
  /// list says a try is under way: asking for a quiz that has none would start one.
  func pickUp() {
    for id in waiting?.kept(me.enrollment) ?? [] where going[id] == nil && !isHeld(id) {
      guard let row = items?[id], row.can_answer, row.has_open_try else { continue }
      let saver = QuizSaver(id: id, home: self)
      let done = Task { [weak self] in
        await saver.pickUp()
        self?.going[id] = nil
      }
      going[id] = (saver, done)
    }
  }

  /// Waits until a quiz's kept answers on their way have landed or failed: its own saver starts only then, so an
  /// older answer never lands after a newer one.
  func pickedUp(_ id: String) async {
    if let one = going[id] { await one.done.value }
  }

  private func isHeld(_ id: String) -> Bool {
    [taken[id], open].contains { $0?.id == id && $0?.holdsAnswers == true }
  }

  // MARK: What came back

  /// quiz-result for each returned quiz the list says can no longer be answered, once, the newest 12.
  private func askBack() async {
    guard let items else { return }
    let ids = returned.filter { id in
      guard let it = items[id], !asked.contains(id) else { return false }
      return !it.can_answer && !it.has_open_try
    }
    for id in ids.prefix(max(0, 12 - asked.count)) {
      asked.insert(id)
      guard let reply = try? await server.quizResult(id, me) else { continue }
      if let got = QuizBack(reply) { back[id] = got }
    }
  }

  /// Submit Corrections, once (s/quiz-fix.ts, send): then the returned view is asked for again, with the fixes and, where the
  /// quiz shows them, the right answers. The sentence to show when they did not go.
  func sendFixes(_ quiz: TakingQuiz, _ fixes: [QuizFixing]) async -> String? {
    do throws(Refusal) {
      try await server.quizFix(quiz.id, fixes, me)
    } catch {
      if end(error) { return nil }
      return QuizFixing.words(error, quiz.back)
    }
    let again = (try? await server.quizResult(quiz.id, me)).flatMap(QuizBack.init)
    let got = again?.fixesSent == true ? again : quiz.back?.with(fixes)
    if let got {
      back[quiz.id] = got
      quiz.show(got)
    }
    return nil
  }

  // MARK: Pictures

  /// A question's picture and its description, asked for once a visit.
  func picture(_ id: String, quiz: String) async -> Picture {
    if let known = pictures[id], known.image != nil { return known }
    var got = Picture(image: nil, words: "")
    if let (url, words) = try? await server.quizPicture(id, quiz: quiz, me), let data = try? await server.file(url) {
      got = Picture(image: UIImage(data: data), words: words)
    }
    pictures[id] = got
    return got
  }
}

/// A returned quiz as the student sees it (s/quiz-model.ts, resultFrom): only what the quiz's Shows allows is read.
struct QuizBack: Equatable, Sendable {
  struct Asked: Identifiable, Equatable, Sendable {
    var question: QuizItemQuestion
    let yours: JSON?
    let result: String?
    let level: Int
    let answer: JSON?
    let accepted: [JSON]
    let note: String
    let why: String
    var canFix: Bool
    /// The fix sent under Corrections, and What Went Wrong.
    var fix: (answer: JSON, why: String)?
    var id: String { question.id }

    static func == (a: Asked, b: Asked) -> Bool {
      a.question == b.question && a.yours == b.yours && a.result == b.result && a.canFix == b.canFix
        && a.fix?.answer == b.fix?.answer && a.fix?.why == b.fix?.why
    }
  }

  let shows: String
  let total: (earned: Double, possible: Double)?
  var questions: [Asked]
  /// A classmate still writes it.
  let wait: Bool
  /// Corrections: how many to fix, and whether the fixes are sent.
  var toFix: Int
  var fixesSent: Bool
  let pointsBack: String?

  static func == (a: QuizBack, b: QuizBack) -> Bool {
    a.shows == b.shows && a.questions == b.questions && a.wait == b.wait
  }

  init?(_ r: QuizResultReply) {
    guard r.returned, let shows = r.shows, ["grade", "right", "answers"].contains(shows) else { return nil }
    self.shows = shows
    if let t = r.total, let earned = t.earned, let possible = t.possible {
      total = (earned, possible)
    } else {
      total = nil
    }
    var asked: [Asked] = []
    if shows != "grade" {
      for raw in r.questions ?? [] {
        guard
          let q = QuizItemQuestion(
            id: raw.id, number: raw.number, kind: raw.kind, prompt: raw.prompt, points: raw.points,
            multiple: raw.multiple,
            choices: raw.choices, body: raw.body, passage: raw.passage, picture: raw.picture)
        else { return nil }
        let answers = shows == "answers"
        asked.append(
          Asked(
            question: q, yours: q.kept(JSON(raw.yourAnswerJSON)),
            result: raw.result.flatMap {
              ["right", "partly", "wrong", "waiting", "out", "level"].contains($0) ? $0 : nil
            },
            level: q.byLevel ? raw.level.flatMap { (1...4).contains($0) ? $0 : nil } ?? 0 : 0,
            answer: answers ? q.keyKept(JSON(raw.answerJSON)) : nil,
            accepted: answers ? raw.acceptedJSON.compactMap { q.keyKept(JSON($0)) } : [],
            note: String((raw.note ?? "").trimmed.prefix(1000)),
            why: answers ? String((raw.why ?? "").trimmed.prefix(500)) : "",
            canFix: raw.can_fix == true && [.choice, .trueFalse, .number, .short].contains(q.kind),
            fix: q.kept(JSON(raw.fixJSON)).map { ($0, String((raw.fix?.why ?? "").trimmed.prefix(500))) }))
      }
    }
    // A passage's questions together, numbered as shown.
    questions = keepingPassages(asked) { $0.question.passage?.id }.enumerated().map { at, one in
      var one = one
      one.question.number = at + 1
      return one
    }
    wait = r.wait == true
    fixesSent = r.corrections?.sent == true
    toFix = r.corrections == nil || fixesSent || r.corrections?.closed == true ? 0 : questions.count { $0.canFix }
    pointsBack = r.corrections?.back
  }

  /// The fixes just sent, where the server's view did not come again.
  func with(_ fixes: [QuizFixing]) -> QuizBack {
    var out = self
    out.fixesSent = true
    out.toFix = 0
    for at in out.questions.indices {
      out.questions[at].canFix = false
      if let sent = fixes.first(where: { $0.question_id == out.questions[at].id }) {
        out.questions[at].fix = (sent.answer, sent.why ?? "")
      }
    }
    return out
  }

  /// The first question that is not right.
  var firstMissed: Int? {
    shows == "grade" ? nil : questions.first { $0.result == "wrong" || $0.result == "partly" }?.question.number
  }
}
