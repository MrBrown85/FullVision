import Foundation
import StudentAPI

/// A quiz's answers saved as the student goes (s/quiz-model.ts, createSaver): each once the student pauses, the newest
/// kept on the device until the server has it, and tried again after a failure, waiting longer each time (3 s doubling
/// to 30 s, or as long as the server asks). A sent, closed or used-up quiz stops it.
@MainActor
final class QuizSaver {
  typealias Waiting = TakingQuiz.Waiting

  /// The quiz it saves for, told how saving stands and what each save said.
  weak var quiz: TakingQuiz?
  private let id: String
  private let home: Quizzes
  private var waiting: [String: Waiting] = [:]
  private var flying: Set<String> = []
  private var timers: [String: Task<Void, Never>] = [:]
  private var retry: Task<Void, Never>?
  private var backoff = 0
  private(set) var stopped = true
  private var offline = false
  private var lastAt: Date?
  /// Questions whose answer the server refused (a Short Answer too long for it): not saved until the student changes it.
  private(set) var refused: Set<String> = []
  /// Sending by itself with the quiz not open (pickUp): one go, and nothing is tried again before the next read.
  private var alone = false

  init(id: String, home: Quizzes) { (self.id, self.home) = (id, home) }

  var isWaiting: Bool { !stopped && !waiting.isEmpty }
  /// The questions with an answer not yet saved.
  var waitingIds: Set<String> { Set(waiting.keys) }

  /// Saving starts. What an earlier visit left waiting is sent now, since it is newer than what the server has: those
  /// answers come back for the quiz to show.
  func start(_ questions: [QuizItemQuestion]) -> [(String, JSON?)] {
    stopped = false
    offline = false
    backoff = 0
    let kept = home.waiting?.read(home.me.enrollment, id, as: [String: Waiting].self) ?? [:]
    var restored: [(String, JSON?)] = []
    for q in questions {
      guard let w = kept[q.id] else { continue }
      let v = q.kept(w.value)
      if w.value != nil, v == nil { continue }
      restored.append((q.id, v))
      waiting[q.id] = Waiting(value: v, version: w.version)
      soon(q.id, 0.15)
    }
    if !waiting.isEmpty { persist() }
    return restored
  }

  /// The class was read and this quiz is not open: what an earlier visit left waiting goes now, once, as it was kept.
  /// Each answer is let go of or kept by the rules of any other save; one that did not go waits for the next read.
  func pickUp() async {
    (stopped, offline, backoff, alone) = (false, false, 0, true)
    waiting = home.waiting?.read(home.me.enrollment, id, as: [String: Waiting].self) ?? [:]
    await withTaskGroup(of: Void.self) { group in
      for qid in waiting.keys { group.addTask { await self.run(qid) } }
    }
    stop()
  }

  /// An answer changed: kept on the device now, and sent once the student pauses (a press waits less than typing).
  func queue(_ qid: String, _ value: JSON?, version: Int?, quick: Bool) {
    guard !stopped else { return }
    refused.remove(qid)
    waiting[qid] = Waiting(value: value, version: version)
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
    if waiting.isEmpty {
      home.waiting?.drop(home.me.enrollment, id)
    } else {
      home.waiting?.keep(waiting, home.me.enrollment, id)
    }
  }

  private func tell() { quiz?.saverChanged() }

  /// How saving stands: waiting, offline, or saved, and when.
  func state(answered: Bool) -> TakingQuiz.Saving {
    if !waiting.isEmpty { return offline ? .offline : .saving }
    if !refused.isEmpty { return .refused }
    return lastAt.map { .saved($0) } ?? (answered ? .saved(nil) : .idle)
  }

  private func run(_ qid: String) async {
    guard !stopped, let sending = waiting[qid], !flying.contains(qid) else { return }
    timers[qid]?.cancel()
    timers[qid] = nil
    flying.insert(qid)
    let outcome: Result<QuizSaveReply, Refusal>
    do throws(Refusal) {
      outcome = .success(
        try await home.server.quizSave(id, question: qid, sending.value, version: sending.version, home.me))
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
      quiz?.heard(reply, about: qid)
      tell()
    case .failure(let error):
      if home.end(error) { return stop() }
      switch error.code {
      case "sent", "quiz_closed", "no_tries_left":
        waiting = [:]
        persist()
        stop()
        await quiz?.stoppedBy(error.code)
      case "bad_answer", "not_found":
        // This one answer can never be saved as it is: let go of it, and the student is told it isn't saved.
        if waiting[qid] == sending {
          waiting[qid] = nil
          if error.code == "bad_answer" { refused.insert(qid) }
        }
        persist()
        tell()
        if error.code == "not_found" { await quiz?.stoppedBy(error.code) }
      default:
        if error.code == "network" { offline = true }
        again(error.code == "too_many" ? Double(min(max(error.wait ?? 1, 1), 120)) : 0)
        tell()
      }
    }
  }

  private func again(_ wait: Double) {
    guard retry == nil, !stopped, !alone else { return }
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
  func flush() async -> Bool {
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
}
