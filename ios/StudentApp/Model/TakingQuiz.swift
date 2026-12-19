import Foundation
import Observation
import StudentAPI

/// One quiz open, by the web page's rules (s/quiz.ts, s/quiz-model.ts): its try, each answer saved as it changes, Send
/// and Try Again. The answer key is never on the device.
@MainActor @Observable
final class TakingQuiz: Identifiable {
  enum Mode: Equatable { case loading, failed(again: Bool), resume, take, check, sent, closed, returned }
  enum Saving: Equatable { case idle, saving, saved(Date?), offline }
  /// An answer waiting to be saved: what it is, and the question's version the student saw. Kept on the device.
  struct Waiting: Codable, Equatable {
    var value: JSON?
    var version: Int?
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
  @ObservationIgnored private var waiting: [String: Waiting] = [:]
  @ObservationIgnored private var flying: Set<String> = []
  @ObservationIgnored private var timers: [String: Task<Void, Never>] = [:]
  @ObservationIgnored private var retry: Task<Void, Never>?
  @ObservationIgnored private var backoff = 0
  @ObservationIgnored private var stopped = true
  @ObservationIgnored private var offline = false
  @ObservationIgnored private var lastAt: Date?
  @ObservationIgnored private var asking = false

  init(id: String, title: String, line: String, back: QuizBack? = nil, in home: Quizzes) {
    (self.id, self.title, self.line, self.back, self.home) = (id, title, line, back, home)
    if back != nil { mode = .returned }
  }

  // MARK: Where it stands

  var count: (done: Int, all: Int, unanswered: [Int]) {
    let left = questions.enumerated().filter { !$0.element.isAnswered(answers[$0.element.id]) }.map { $0.offset + 1 }
    return (questions.count - left.count, questions.count, left)
  }
  /// What a try may do after Send, in a sentence.
  var triesNote: String {
    if tries == 1 { return "You get one try. After you send, your teacher can reopen it if you need to finish." }
    if tries == 0 { return "You can try this quiz again after you send." }
    let left = triesLeft ?? 0
    return left > 0
      ? "This quiz allows \(tries) tries. After you send, you have \(left) \(left == 1 ? "try" : "tries") left."
      : "This is your last try. After you send, your teacher can reopen it if you need to finish."
  }
  var closedOn: String? { Day(closesOn).map(\.short) }
  /// Waiting to be saved, so Sign Out says so.
  var isWaiting: Bool { !stopped && !waiting.isEmpty }

  // MARK: Opening

  func load(again: Bool = false) async {
    if again { busy = true } else if mode != .returned { mode = .loading }
    defer { busy = false }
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
    (tries, triesLeft, closed, closesOn) = (reply.quiz.tries ?? 0, reply.quiz.tries_left, reply.quiz.closed, reply.quiz.closes_on)
    let sent = reply._try?.sent == true
    (tryNumber, sentAt) = (reply._try?.number ?? 0, reply._try?.sent_at ?? "")
    canAnswer = reply.can_answer && reply._try != nil && !sent
    canTryAgain = reply.can_try_again
    versions = reply.versions.additionalProperties
    changed = Set(reply.changed)
    (message, note, saving) = (note, nil, .idle)
    if canAnswer { startSaving() } else { home.waiting?.drop(home.me.enrollment, id) }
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
      case "quiz_closed": "This quiz closed, so you can’t start another try."
      case "no_tries_left": "You have no tries left on this quiz."
      case "too_many": "FullVision is busy right now. Wait a minute and try again."
      case "not_found", "bad_request": "This quiz can’t open right now. Ask your teacher."
      default: "Couldn’t reach FullVision. Check your internet and try again."
      }
    if questions.isEmpty { mode = .failed(again: !final) } else if final { canTryAgain = false }
  }

  /// The quiz stopped taking answers while it was open: sent on another phone, or closed.
  private func stoppedBy(_ code: String) async {
    note =
      switch code {
      case "sent": "This quiz was sent on another phone."
      case "quiz_closed": "This quiz closed while you were answering. Your answers are saved."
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
    queue(q.id, value, quick: quick)
    home.remember(self, sent: false)
  }
  /// Keep My Answer: the answer saved again to the question as it is now, which takes the notice away.
  func keepAnswer(_ q: QuizItemQuestion) {
    changed.remove(q.id)
    queue(q.id, answers[q.id], quick: true)
  }

  // MARK: Saving as the student goes (s/quiz-model.ts, createSaver)

  private func startSaving() {
    stopped = false
    offline = false
    backoff = 0
    // What an earlier visit left waiting, sent now; it is newer than what the server has.
    let kept = home.waiting?.read(home.me.enrollment, id, as: [String: Waiting].self) ?? [:]
    for q in questions {
      guard let w = kept[q.id] else { continue }
      let v = q.kept(w.value)
      if w.value != nil, v == nil { continue }
      answers[q.id] = v
      waiting[q.id] = Waiting(value: v, version: w.version)
      soon(q.id, 0.15)
    }
    if !waiting.isEmpty {
      persist()
      saving = .saving
    }
  }

  private func queue(_ qid: String, _ value: JSON?, quick: Bool) {
    guard !stopped else { return }
    waiting[qid] = Waiting(value: value, version: versions[qid])
    persist()
    if !flying.contains(qid) { soon(qid, quick ? 0.15 : 0.7) }
    tell()
  }

  private func soon(_ qid: String, _ seconds: Double) {
    timers[qid]?.cancel()
    timers[qid] = Task { [weak self] in
      guard (try? await Task.sleep(for: .seconds(seconds))) != nil else { return }
      self?.timers[qid] = nil
      await self?.run(qid)
    }
  }

  private func persist() {
    if waiting.isEmpty { home.waiting?.drop(home.me.enrollment, id) } else { home.waiting?.keep(waiting, home.me.enrollment, id) }
  }

  private func tell() {
    saving = !waiting.isEmpty ? (offline ? .offline : .saving) : lastAt.map { .saved($0) } ?? (count.done > 0 ? .saved(nil) : .idle)
    home.changedWaiting()
  }

  private func run(_ qid: String) async {
    guard !stopped, let sending = waiting[qid], !flying.contains(qid) else { return }
    timers[qid]?.cancel()
    timers[qid] = nil
    flying.insert(qid)
    let outcome: Result<QuizSaveReply, Refusal>
    do throws(Refusal) {
      outcome = .success(try await home.server.quizSave(id, question: qid, sending.value, version: sending.version, home.me))
    } catch { outcome = .failure(error) }
    flying.remove(qid)
    guard !stopped else { return }
    switch outcome {
    case .success(let reply):
      (offline, backoff) = (false, 0)
      lastAt = reply.saved_at.flatMap(Day.moment) ?? Date()
      if waiting[qid] == sending {
        waiting[qid] = nil
        persist()
      } else if waiting[qid] != nil, timers[qid] == nil {
        soon(qid, 0.15)
      }
      heard(reply, about: qid)
      tell()
    case .failure(let error):
      if home.end(error) { return stop() }
      switch error.code {
      case "sent", "quiz_closed", "no_tries_left":
        waiting = [:]
        persist()
        stop()
        await stoppedBy(error.code)
      case "bad_answer", "not_found":
        // This one answer can never be saved as it is: let go of it.
        if waiting[qid] == sending { waiting[qid] = nil }
        persist()
        tell()
        if error.code == "not_found" { await stoppedBy(error.code) }
      default:
        if error.code == "network" { offline = true }
        again(error.code == "too_many" ? Double(min(max(error.wait ?? 1, 1), 120)) : 0)
        tell()
      }
    }
  }

  private func again(_ wait: Double) {
    guard retry == nil, !stopped else { return }
    let seconds = wait > 0 ? wait : min(3 * pow(2, Double(backoff)), 30)
    backoff += 1
    retry = Task { [weak self] in
      guard (try? await Task.sleep(for: .seconds(seconds))) != nil, let self else { return }
      retry = nil
      for qid in waiting.keys { await run(qid) }
    }
  }

  /// Back online, or the app came back: what waits goes now.
  func tryAgain() {
    guard !stopped, !waiting.isEmpty else { return }
    retry?.cancel()
    (retry, offline, backoff) = (nil, false, 0)
    for qid in waiting.keys { Task { await run(qid) } }
    tell()
  }

  /// Everything waiting sent now. true when nothing is left waiting.
  private func flush() async -> Bool {
    retry?.cancel()
    retry = nil
    for _ in 0..<4 {
      if waiting.isEmpty { return true }
      if stopped { return false }
      for qid in waiting.keys { timers[qid]?.cancel() }
      await withTaskGroup(of: Void.self) { group in
        for qid in waiting.keys { group.addTask { await self.run(qid) } }
      }
      while !flying.isEmpty { try? await Task.sleep(for: .milliseconds(50)) }
      if offline { break }
    }
    return waiting.isEmpty
  }

  func stop() {
    stopped = true
    for timer in timers.values { timer.cancel() }
    timers = [:]
    retry?.cancel()
    retry = nil
  }

  // MARK: A question changed while the student writes (s/quiz-changed.ts)

  /// A save says the question moved on, or names one this screen has not marked: the quiz is asked again, quietly,
  /// and each question's words follow. No answer is changed.
  private func heard(_ reply: QuizSaveReply, about qid: String) {
    let moved = reply.version.map { now in versions[qid].map { $0 != now } ?? false } ?? false
    let shown = Set(questions.map(\.id))
    let now = Set(reply.changed).intersection(shown).subtracting(waiting.keys)
    if moved || !now.subtracting(changed).isEmpty { Task { await lookAgain() } } else { changed = now }
  }

  private func lookAgain() async {
    guard !asking else { return }
    asking = true
    defer { asking = false }
    guard let reply = try? await home.server.quiz(id, newTry: false, home.me), mode == .take || mode == .check || mode == .resume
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
    changed = Set(reply.changed).subtracting(waiting.keys)
  }

  // MARK: Sending

  func send() async {
    guard !busy, !stopped else { return }
    (busy, message) = (true, nil)
    defer { busy = false }
    guard await flush() else {
      message =
        "Your answers are saved on this phone, but they haven’t reached FullVision yet. Check your internet, then press Send again."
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
        ? "FullVision is busy right now. Wait a minute, then press Send again."
        : "Couldn’t reach FullVision. Your answers are saved. Check your internet, then press Send again."
    }
  }

  func tryAgainQuiz() async {
    guard mode == .sent, canTryAgain, !busy else { return }
    await load(again: true)
  }

  // MARK: The line under the questions

  func savedLine(demo: Bool) -> String {
    switch saving {
    case .offline: "Saved on this phone. It’ll send when you’re back online."
    case .saving: "Saving…"
    case .saved(let at):
      "Saved" + (at.map { " · " + $0.formatted(date: .omitted, time: .shortened) } ?? "")
        + (demo ? "" : " · You can finish on another phone")
    case .idle: "Your answers save as you go."
    }
  }
}
