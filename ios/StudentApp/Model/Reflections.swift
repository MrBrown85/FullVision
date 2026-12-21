import Foundation
import Observation
import StudentAPI

/// Reflect's list for the class that is open, and the reflection being answered, by the web page's rules (s/app.ts).
@MainActor @Observable
final class Reflections {
  /// nil until the server says.
  private(set) var list: [ReflectionRow]?
  private(set) var failed = false
  var answering: Answering?
  /// Reflections with answers kept and not sent: their button reads Continue.
  private(set) var started: Set<String> = []

  @ObservationIgnored let server: any StudentServer
  @ObservationIgnored let me: SignedIn
  /// nil in Demo Mode, which keeps nothing on the device: its answers live only while the app is open.
  @ObservationIgnored private var drafts: Drafts?
  @ObservationIgnored private var inMemory: [String: [String: Answer]] = [:]
  @ObservationIgnored private let ended: (Refusal) -> Void
  @ObservationIgnored private var asks = 0
  @ObservationIgnored private var askedAt = Date.distantPast
  /// Sent here, until the server's own list says so.
  @ObservationIgnored private var sent: [String: String] = [:]

  init(server: any StudentServer, me: SignedIn, drafts: Drafts?, ended: @escaping (Refusal) -> Void) {
    (self.server, self.me, self.drafts, self.ended) = (server, me, drafts, ended)
  }

  /// Signed out: an answer still being kept must not be written after the drafts are gone.
  func stop() { (drafts, answering, inMemory, started) = (nil, nil, [:], []) }

  func kept(_ id: String) -> [String: Answer]? { drafts?.read(me.enrollment, id) ?? inMemory[id] }
  func keep(_ answers: [String: Answer], _ id: String) {
    if let drafts { drafts.keep(answers, me.enrollment, id) } else { inMemory[id] = answers }
    started.insert(id)
  }
  private func drop(_ id: String) {
    drafts?.drop(me.enrollment, id)
    inMemory[id] = nil
    started.remove(id)
  }

  func read(olderThan seconds: TimeInterval = 0, now: Date = Date()) async {
    guard now.timeIntervalSince(askedAt) >= seconds else { return }
    askedAt = now
    asks += 1
    let mine = asks
    do throws(Refusal) {
      let reply = try await server.reflections(me)
      guard mine == asks else { return }
      list = reply.questionnaires.filter { ["open", "not_open_yet", "sent"].contains($0.state) }.map(asSent)
      failed = false
      let open = Set(rows("open").map(\.id))
      drafts?.keepOnly(open, me.enrollment)
      inMemory = inMemory.filter { open.contains($0.key) }
      started = Set(open.filter { kept($0) != nil })
    } catch {
      guard mine == asks else { return }
      if !end(error) { failed = list == nil }
      askedAt = .distantPast
    }
  }

  func rows(_ state: String) -> [ReflectionRow] { (list ?? []).filter { $0.state == state } }
  /// The badge: open, and not answered yet.
  var openCount: Int { rows("open").count }

  private func asSent(_ row: ReflectionRow) -> ReflectionRow {
    guard let at = sent[row.id], row.state != "sent" else { return row }
    var row = row
    (row.state, row.sent_at) = ("sent", at)
    return row
  }

  func start(_ row: ReflectionRow, course: String) async {
    let answering = Answering(row: row, course: course, in: self)
    self.answering = answering
    await answering.open()
  }

  /// It is in: its row says so at once, and the server's own list follows.
  func wasSent(_ id: String, at: String?) async {
    sent[id] = at ?? Date().formatted(.iso8601)
    list = list?.map(asSent)
    drop(id)
    await read()
  }

  /// `closed` and `not_found` are said of one reflection here, and not of the class.
  func end(_ refusal: Refusal) -> Bool {
    guard ["signed_out", "card_stopped", "card_expired"].contains(refusal.code) else { return false }
    answering = nil
    ended(refusal)
    return true
  }
}

/// One reflection being answered (s/questionnaire.ts): its parts, the answers so far, and sending them once.
@MainActor @Observable
final class Answering: Identifiable {
  enum Step: Equatable { case opening, refused(String), asking, sent }

  private(set) var step: Step = .opening
  private(set) var parts: [ReflectionPart] = []
  private(set) var goal: CourseGoal?
  private(set) var message: String?
  private(set) var isSending = false
  /// The parts after the first that are open.
  var path: [Int] = []
  /// A question to bring into view.
  var bringUp: String?
  private(set) var answers: [String: Answer] = [:]

  let id: String
  let title: String
  let course: String
  @ObservationIgnored private let home: Reflections
  /// A choice question's own order, the same for as long as it is open.
  @ObservationIgnored private var shuffled: [String: [String]] = [:]
  @ObservationIgnored private var keeping: Task<Void, Never>?

  init(row: ReflectionRow, course: String, in home: Reflections) {
    (id, title, self.course, self.home) = (row.id, row.title, course, home)
  }

  func open() async {
    step = .opening
    do throws(Refusal) {
      let reply = try await home.server.reflection(id, home.me)
      guard !reply.parts.isEmpty else { throw Refusal() }
      (parts, goal) = (reply.parts, reply.context?.course_goal)
      answers = home.kept(id) ?? [:]
      step = .asking
    } catch {
      if home.end(error) { return }
      step = .refused(error.reflectWords(sending: false))
      // The list may have changed under it: sent elsewhere, closed, or taken back.
      if ["already_sent", "closed", "not_found"].contains(error.code) { await home.read() }
    }
  }

  // MARK: The questions

  /// With no goal written yet there is nothing to check on, so its questions are not asked.
  func questions(_ part: ReflectionPart) -> [Question] { groups(part).flatMap { $0.hasNothing ? [] : $0.questions } }

  /// A Goal Check-In's questions under its two headings; any other part's under none.
  func groups(_ part: ReflectionPart) -> [Group] {
    guard part.kind == "goal_checkin" else { return [Group(kind: .plain, questions: part.questions)] }
    var groups: [Group] = []
    for question in part.questions {
      switch question.kind {
      case "goal_status": groups.append(Group(kind: .course(goal), questions: [question]))
      case "core_pick": groups.append(Group(kind: .core, questions: [question]))
      default:
        if groups.isEmpty { groups.append(Group(kind: .plain, questions: [])) }
        groups[groups.count - 1].questions.append(question)
      }
    }
    return groups
  }
  struct Group {
    enum Kind { case plain, course(CourseGoal?), core }
    let kind: Kind
    var questions: [Question]
    var hasNothing: Bool { if case .course(let goal) = kind { (goal?.text ?? "").trimmed.isEmpty } else { false } }
  }

  /// "this class" in a ready-made question reads as the class's name. The teacher's own words stay as they are.
  func prompt(_ question: Question, in part: ReflectionPart) -> String {
    part.kind == "custom" ? question.prompt : question.prompt.replacing(/\bthis class\b/, with: course)
  }

  func choices(_ question: Question) -> [String] {
    guard question.options?.shuffle == true else { return question.choices }
    if let order = shuffled[question.id], Set(order) == Set(question.choices) { return order }
    shuffled[question.id] = question.choices.shuffled()
    return shuffled[question.id]!
  }

  // MARK: The answers

  func answer(_ question: Question) -> Answer? { answers[question.id] }
  /// Kept once the student pauses.
  func set(_ answer: Answer?, for question: Question) {
    answers[question.id] = answer.map(question.fitted)
    if message != nil, firstMissing == nil { message = nil }
    keeping?.cancel()
    keeping = Task {
      guard (try? await Task.sleep(for: .milliseconds(400))) != nil else { return }
      keep()
    }
  }
  func keep() {
    keeping?.cancel()
    guard step == .asking, !answers.isEmpty else { return }
    home.keep(answers, id)
  }

  /// The questions every student answers. The private note to the teacher is extra.
  private var counted: [Question] { parts.flatMap(questions).filter { !$0.isPrivate && !$0.isSection } }
  var count: (done: Int, all: Int) { (counted.count { $0.isDone(answers[$0.id]) }, counted.count) }

  private var firstMissing: (part: Int, question: Question)? {
    for (at, part) in parts.enumerated() {
      if let question = questions(part).first(where: { $0.isRequired && !$0.isSection && !$0.isDone(answers[$0.id]) }) {
        return (at, question)
      }
    }
    return nil
  }

  func send() async {
    guard step == .asking, !isSending else { return }
    if let missing = firstMissing {
      message = "Answer the questions marked with a star first."
      return show(missing.part, missing.question.id)
    }
    let asked = parts.flatMap(questions)
    let sending = Dictionary(uniqueKeysWithValues: asked.compactMap { q in q.clean(answers[q.id]).map { (q.id, $0) } })
    guard !sending.isEmpty else { return message = "Answer at least one question before you submit." }
    keep()
    (isSending, message) = (true, nil)
    defer { isSending = false }
    var at: String?
    do throws(Refusal) { at = try await home.server.answer(id, sending, home.me) } catch {
      if home.end(error) { return }
      // An earlier try landed, and its answer was lost.
      guard error.code == "already_sent" else {
        message = error.reflectWords(sending: true)
        if let wrong = error.question, let part = parts.firstIndex(where: { $0.questions.contains { $0.id == wrong } })
        {
          show(part, wrong)
        }
        return
      }
    }
    path = []
    step = .sent
    await home.wasSent(id, at: at)
  }

  private func show(_ part: Int, _ question: String) {
    path = part == 0 ? [] : Array(1...part)
    bringUp = question
  }

  /// It goes on the student's report, so their family reads it.
  var goesHome: Bool { parts.contains { $0.kind == "core_reflection" } }
}
