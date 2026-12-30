import Foundation
import Observation
import StudentAPI

/// How far a try has got: how many are answered, of how many, and the numbers still blank.
struct Answered {
  let done: Int
  let all: Int
  let unanswered: [Int]
}

/// One quiz open, by the web page's rules (s/quiz.ts, s/quiz-model.ts): its try, each answer saved as it changes, Send
/// and Try Again. The answer key is never on the device.
@MainActor @Observable
final class TakingQuiz: Identifiable {
  enum Mode: Equatable { case loading, failed(again: Bool), resume, take, check, sent, closed, returned }
  enum Saving: Equatable { case idle, saving, saved(Date?), offline, refused }
  /// An answer waiting to be saved: what it is, and the question's version the student saw. Kept on the device, with
  /// what it was given over, so that by itself it never replaces one given since elsewhere.
  struct Waiting: Codable, Equatable {
    var value: JSON?
    var version: Int?
    var over: Held?
  }
  /// What the server last told this phone it holds for a question, nothing included, and in which try.
  struct Held: Codable, Equatable {
    var answer: JSON?
    var tryNumber: Int?
  }

  private(set) var mode: Mode = .loading
  private(set) var questions: [QuizItemQuestion] = []
  private(set) var answers: [String: JSON] = [:]
  private(set) var tries = 0
  private(set) var triesLeft: Int?
  private(set) var closed = false
  private(set) var closesOn: String?
  private(set) var tryNumber = 0
  private(set) var sentAt = ""
  private(set) var canTryAgain = false
  private(set) var saving: Saving = .idle
  /// Each question's version, and those this try answered before the teacher last changed them.
  private(set) var versions: [String: Int] = [:]
  private(set) var changed: Set<String> = []
  private(set) var message: String?
  private(set) var busy = false
  private(set) var back: QuizBack?
  /// A question to bring into view.
  var bringUp: String?

  let id: String
  let title: String
  /// "Science 8 · Block B · Due Tue, Dec 22"
  let line: String
  @ObservationIgnored let home: Quizzes
  @ObservationIgnored private var canAnswer = false
  @ObservationIgnored private var note: String?
  @ObservationIgnored private let saver: QuizSaver
  @ObservationIgnored private var asking = false
  /// The loads under way: until each is over, the saver may be about to start.
  @ObservationIgnored private var loading = 0

  /// The returned view as it now stands: the fixes sent.
  func show(_ got: QuizBack) { back = got }

  init(id: String, title: String, line: String, back: QuizBack? = nil, in home: Quizzes) {
    (self.id, self.title, self.line, self.back, self.home) = (id, title, line, back, home)
    saver = QuizSaver(id: id, home: home)
    saver.quiz = self
    if back != nil { mode = .returned }
  }

  // MARK: Where it stands

  var count: Answered {
    let left = questions.enumerated().filter { !$0.element.isAnswered(answers[$0.element.id]) }.map { $0.offset + 1 }
    return Answered(done: questions.count - left.count, all: questions.count, unanswered: left)
  }
  /// What a try may do after Send, in a sentence.
  var triesNote: String {
    if tries == 1 { return "This quiz allows one try. After you submit, only your teacher can reopen it." }
    if tries == 0 { return "You can retake this quiz after you submit." }
    let left = triesLeft ?? 0
    return left > 0
      ? "This quiz allows \(tries) tries. After you submit, you have \(left) \(left == 1 ? "try" : "tries") left."
      : "This is your last try. After you submit, only your teacher can reopen it."
  }
  var closedOn: String? { Day(closesOn).map(\.short) }
  /// Waiting to be saved, so Sign Out says so.
  var isWaiting: Bool { saver.isWaiting }
  /// Its own saver sends its answers, or is about to: nothing else may send them (Quizzes.pickUp).
  var holdsAnswers: Bool { loading > 0 || !saver.stopped }

  // MARK: Opening

  func load(again: Bool = false) async {
    if again { busy = true } else if mode != .returned { mode = .loading }
    loading += 1
    defer { (busy, loading) = (false, loading - 1) }
    // Answers an earlier visit kept may be on their way by themselves: this quiz's saver starts after them.
    await home.pickedUp(id)
    do throws(Refusal) {
      let reply = try await home.server.quiz(id, newTry: again, home.me)
      adopt(reply, first: !again)
    } catch {
      refuse(error)
    }
  }

  private func adopt(_ reply: QuizReply, first: Bool) {
    let read = reply.questions.map(QuizItemQuestion.init)
    guard !read.contains(where: { $0 == nil }) else { return refuse(Refusal(code: "not_found")) }
    stop()
    questions = keepingPassages(read.compactMap { $0 }) { $0.passage?.id }
    var given: [String: JSON] = [:]
    for q in questions { if let v = q.kept(JSON(reply.answers.json[q.id])) { given[q.id] = v } }
    answers = given
    (tries, triesLeft, closed, closesOn) = (
      reply.quiz.tries ?? 0, reply.quiz.tries_left, reply.quiz.closed, reply.quiz.closes_on
    )
    let sent = reply._try?.sent == true
    (tryNumber, sentAt) = (reply._try?.number ?? 0, reply._try?.sent_at ?? "")
    canAnswer = reply.can_answer && reply._try != nil && !sent
    canTryAgain = reply.can_try_again
    versions = reply.versions.additionalProperties
    changed = Set(reply.changed)
    (message, note, saving) = (note, nil, .idle)
    if canAnswer {
      for (qid, value) in saver.start(questions, reply) { answers[qid] = value }
      if saver.isWaiting { saving = .saving }
    } else {
      home.waiting?.drop(home.me.enrollment, id)
    }
    let n = count
    mode = sent ? .sent : canAnswer ? .take : .closed
    if mode == .take, first, n.done > 0, n.done < n.all { mode = .resume }
    if mode == .take, n.done > 0 { saving = saving == .saving ? .saving : .saved(nil) }
    home.remember(self, sent: sent)
  }

  private func refuse(_ error: Refusal) {
    if home.end(error) { return }
    let final = ["not_found", "bad_request", "quiz_closed", "no_tries_left"].contains(error.code)
    message =
      switch error.code {
      case "quiz_closed": "This quiz is closed, so another try cannot be started."
      case "no_tries_left": "You have no tries left on this quiz."
      case "too_many": "FullVision is busy. Wait one minute and try again."
      case "not_found", "bad_request": "This quiz cannot be opened now. Ask your teacher."
      default: "FullVision could not be reached. Check the internet connection and try again."
      }
    if questions.isEmpty { mode = .failed(again: !final) } else if final { canTryAgain = false }
  }

  /// The quiz stopped taking answers while it was open: sent on another phone, or closed.
  func stoppedBy(_ code: String) async {
    note =
      switch code {
      case "sent": "This quiz was submitted on another device."
      case "quiz_closed": "This quiz closed before you submitted. Your answers are saved."
      case "no_tries_left": "You have no tries left."
      default: "This quiz changed. Your answers are saved."
      }
    await load()
  }

  // MARK: Moving about

  func carryOn() {
    mode = .take
    bringUp = changedFirst ?? count.unanswered.first.map { questions[$0 - 1].id }
  }
  /// Where Pick Up Where You Left Off goes.
  var carryOnAt: Int {
    if let first = questions.firstIndex(where: { changed.contains($0.id) }) { return first + 1 }
    return count.unanswered.first ?? 1
  }
  private var changedFirst: String? { questions.first { changed.contains($0.id) }?.id }
  func nextUnanswered() { bringUp = count.unanswered.first.map { questions[$0 - 1].id } }
  func askToSend() { (mode, message) = (.check, nil) }
  func goBack(to number: Int? = nil) {
    (mode, message) = (.take, nil)
    if let number, number <= questions.count { bringUp = questions[number - 1].id }
  }

  // MARK: Answering

  func answer(_ q: QuizItemQuestion) -> JSON? { answers[q.id] }
  /// An answer changed: kept now, and saved once the student pauses (a press waits less than typing).
  func set(_ value: JSON?, for q: QuizItemQuestion, quick: Bool = false) {
    guard mode == .take else { return }
    answers[q.id] = value
    changed.remove(q.id)
    saver.queue(q.id, value, version: versions[q.id], quick: quick)
    home.remember(self, sent: false)
  }
  /// Keep Answer: the answer saved again to the question as it is now, which takes the notice away.
  func keepAnswer(_ q: QuizItemQuestion) {
    changed.remove(q.id)
    saver.queue(q.id, answers[q.id], version: versions[q.id], quick: true)
  }

  /// Back online, or the app came back: what waits goes now.
  func tryAgain() { saver.tryAgain() }
  func stop() { saver.stop() }
  /// The saver's news: how saving stands now.
  func saverChanged() {
    saving = saver.state(answered: count.done > 0)
    home.changedWaiting()
  }

  // MARK: A question changed while the student writes (s/quiz-changed.ts)

  /// A save says the question moved on, or names one this screen has not marked: the quiz is asked again, quietly,
  /// and each question's words follow. No answer is changed.
  func heard(_ reply: QuizSaveReply, about qid: String) {
    let moved = reply.version.map { now in versions[qid].map { $0 != now } ?? false } ?? false
    let shown = Set(questions.map(\.id))
    let now = Set(reply.changed).intersection(shown).subtracting(saver.waitingIds)
    if moved || !now.subtracting(changed).isEmpty { Task { await lookAgain() } } else { changed = now }
  }

  private func lookAgain() async {
    guard !asking else { return }
    asking = true
    defer { asking = false }
    guard let reply = try? await home.server.quiz(id, newTry: false, home.me),
      mode == .take || mode == .check || mode == .resume
    else { return }
    let read = reply.questions.compactMap(QuizItemQuestion.init)
    // A question added or taken off waits for the next open.
    guard Set(read.map(\.id)) == Set(questions.map(\.id)) else { return }
    let byId = Dictionary(uniqueKeysWithValues: read.map { ($0.id, $0) })
    questions = questions.map { old in
      var q = byId[old.id] ?? old
      q.number = old.number
      return q
    }
    versions = reply.versions.additionalProperties
    changed = Set(reply.changed).subtracting(saver.waitingIds)
  }

  // MARK: Sending

  func send() async {
    guard !busy, !saver.stopped else { return }
    (busy, message) = (true, nil)
    defer { busy = false }
    guard await saver.flush() else {
      message =
        "Your answers are saved on this phone but have not reached FullVision. Check the internet connection, then choose Submit Answers again."
      return
    }
    if let first = notSaved.first {
      goBack(to: first)
      message = "Question \(first)’s answer was not saved. Change it, then choose Submit Answers again."
      return
    }
    do throws(Refusal) {
      let reply = try await home.server.quizSend(id, home.me)
      stop()
      home.waiting?.drop(home.me.enrollment, id)
      sentAt = reply.sent_at ?? ""
      triesLeft = reply.tries_left
      canTryAgain = reply.can_try_again
      changed = []
      mode = .sent
      home.remember(self, sent: true)
    } catch {
      if ["sent", "quiz_closed"].contains(error.code) { return await stoppedBy(error.code) }
      if home.end(error) { return }
      message =
        error.code == "too_many"
        ? "FullVision is busy. Wait one minute, then choose Submit Answers again."
        : "FullVision could not be reached. Your answers are saved. Check the internet connection, then choose Submit Answers again."
    }
  }

  func tryAgainQuiz() async {
    guard mode == .sent, canTryAgain, !busy else { return }
    await load(again: true)
  }

  // MARK: The line under the questions

  /// The numbers of the questions whose answer the server refused.
  var notSaved: [Int] { questions.indices.filter { saver.refused.contains(questions[$0].id) }.map { $0 + 1 } }

  func savedLine(demo: Bool) -> String {
    switch saving {
    case .offline: "Saved on this phone. It will be sent when the phone is online."
    case .saving: "Saving…"
    case .saved(let at):
      "Saved" + (at.map { " · " + $0.formatted(date: .omitted, time: .shortened) } ?? "")
        + (demo ? "" : " · You can finish on another phone")
    case .idle: "Answers save automatically."
    case .refused:
      notSaved.count == 1
        ? "Question \(notSaved[0])’s answer was not saved. Change it."
        : "Questions " + notSaved.map(String.init).joined(separator: ", ") + " were not saved. Change them."
    }
  }
}
