import Foundation
import StudentAPI
import UIKit

/// Demo Mode's answers, made on the device as the web page makes them (s/app.ts): any code opens the sample card, and
/// Add Card opens the second sample class. Nothing is sent.
actor DemoServer: StudentServer {
  static let code = "P3R8WDK4"
  static let number = "1234567"
  static let password = "4821"
  static var birthday: Day { Day("\(Day.calendar.component(.year, from: Date()) - 13)-03-14")! }

  let grading: DemoClass.Grading
  let recordingSample: DemoClass.RecSample
  let revising: Bool
  let check: String
  private(set) var opened: [String] = []
  private var triesLeft = 5

  /// `keeping`: the classes already open, when the sample's grading is changed.
  init(
    grading: DemoClass.Grading = .proficiency, revising: Bool = false, check: String = "identity",
    keeping: [String] = [], recording: DemoClass.RecSample = .none
  ) {
    (self.grading, self.revising, self.check, recordingSample) = (grading, revising, check, recording)
    opened = keeping
  }

  func card(_ code: String) throws(Refusal) -> CardReply {
    guard triesLeft > 0 else { throw Refusal(code: "card_locked") }
    let page = try sample(second: !opened.isEmpty)
    return CardReply(
      ok: true, kind: .card, student: .init(first_name: page.student.first_name),
      course: .init(name: page.course.name, block: page.course.block), check: check, also_password: false)
  }

  func verify(_ code: String, _ proof: Proof) throws(Refusal) -> VerifyReply {
    try accept(proof)
    opened = []
    return try open(sample(second: false), token: "demo")
  }

  func addCard(_ code: String, _ proof: Proof, session: String) throws(Refusal) -> VerifyReply {
    try accept(proof)
    return try open(sample(second: true), token: nil)
  }

  func page(_ signedIn: SignedIn) throws(Refusal) -> PageReply {
    guard opened.contains(signedIn.enrollment),
      var page = try samples().first(where: { $0.student.enrollment_id == signedIn.enrollment })
    else { throw Refusal(code: "not_found") }
    page.classes = try classes()
    return page
  }

  func seen(_ ids: [String], _ signedIn: SignedIn) {}
  func done(session: String) {}

  /// The web page's own sample handouts (assets/sample-handouts), by their names.
  func handoutPages(_ id: String, _ signedIn: SignedIn) throws(Refusal) -> [URL] {
    let handout = try samples().flatMap(\.assessments).flatMap { $0.resources ?? [] }.first { $0.id == id }
    let names =
      switch handout?.title {
      case "Study Guide": ["study-guide-1", "study-guide-2"]
      case "Poster Checklist": ["poster-checklist-1", "poster-checklist-2"]
      case "Proposal Planner": ["proposal-planner-1", "proposal-planner-2"]
      case "Lab Safety Checklist": ["safety-checklist-1"]
      default: [String]()
      }
    return names.compactMap { URL(string: "demo:" + $0) }
  }
  func handoutOriginal(_ id: String, _ signedIn: SignedIn) -> URL? { nil }
  /// Demo Mode keeps nothing.
  func keepOriginal(_ docx: Data, with submission: String, _ signedIn: SignedIn) {}
  /// The web page's Demo Mode has no handout of these kinds, so none is asked for.
  func handoutFile(_ id: String, _ signedIn: SignedIn) throws(Refusal) -> HandoutFileReply { throw Refusal() }

  // MARK: Bulletins, the first class's alone, with what was seen and chosen kept here until Sign Out

  private var saw: [String: String] = [:]
  private var reactions: [String: String?] = [:]

  /// A sample from later today is five minutes old, as on the web page, but still today's just after midnight.
  static func latestPost(now: Date) -> Date { max(now.addingTimeInterval(-300), Day.calendar.startOfDay(for: now)) }

  func bulletins(_ signedIn: SignedIn) throws(Refusal) -> BulletinsReply {
    guard var reply = try? DemoClass.bulletins() else { throw Refusal() }
    let latest = Self.latestPost(now: Date())
    for at in reply.bulletins.indices {
      let id = reply.bulletins[at].id
      if let posted = Day.moment(reply.bulletins[at].posted_at), posted > latest {
        reply.bulletins[at].posted_at = latest.formatted(.iso8601)
      }
      if let seen = saw[id] { reply.bulletins[at].seen_at = seen }
      if let word = reactions[id] { reply.bulletins[at].reaction = word }
    }
    let first = reply.new[0].enrollment_id
    reply.new = opened.map {
      NewBulletins(enrollment_id: $0, count: $0 == first ? reply.bulletins.count { $0.seen_at == nil } : 0)
    }
    if signedIn.enrollment != first { reply.bulletins = [] }
    return reply
  }
  func sawBulletins(_ ids: [String], _ signedIn: SignedIn) {
    for id in ids where saw[id] == nil { saw[id] = Date().formatted(.iso8601) }
  }
  func react(_ word: String?, to bulletin: String, _ signedIn: SignedIn) -> String? {
    reactions[bulletin] = .some(word)
    return word
  }
  func bulletinPages(_ file: String, _ signedIn: SignedIn) -> [URL] {
    let title = (try? DemoClass.bulletins())?.bulletins.flatMap(\.files).first { $0.id == file }?.title
    let names = title == "Photo" ? ["cell-board-1"] : ["cell-theory-1", "cell-theory-2"]
    return names.compactMap { URL(string: "demo:" + $0) }
  }

  // MARK: Reflect, the first class's alone

  private var answered: [String: String] = [:]

  func reflections(_ signedIn: SignedIn) throws(Refusal) -> ReflectionsReply {
    guard var reply = try? DemoClass.reflect().list else { throw Refusal() }
    if signedIn.enrollment != opened.first { reply.questionnaires = [] }
    for at in reply.questionnaires.indices {
      if let sent = answered[reply.questionnaires[at].id] {
        (reply.questionnaires[at].state, reply.questionnaires[at].sent_at) = ("sent", sent)
      }
    }
    return reply
  }
  func reflection(_ id: String, _ signedIn: SignedIn) throws(Refusal) -> ReflectionReply {
    guard let sample = try? DemoClass.reflect() else { throw Refusal() }
    let open = sample.list.questionnaires.filter { $0.state == "open" }
    guard let at = open.firstIndex(where: { $0.id == id }) else { throw Refusal(code: "not_found") }
    if answered[id] != nil { throw Refusal(code: "already_sent") }
    return sample.open[at]
  }
  func answer(_ id: String, _ answers: [String: Answer], _ signedIn: SignedIn) -> String? {
    answered[id] = Date().formatted(.iso8601)
    return answered[id]
  }

  // MARK: The sample quiz, the first class's alone (s/quiz.ts, demoStep). It never comes back here.

  private struct Attempt {
    let number: Int
    let order: [String]
    var answers: [String: JSON] = [:]
    let at: String
    var sentAt: String?
  }
  private var attempts: [Attempt] = []

  func quizList(_ signedIn: SignedIn) throws(Refusal) -> QuizListReply {
    guard signedIn.enrollment == opened.first, let sample = try? DemoClass.quiz() else {
      return QuizListReply(ok: true, quizzes: [])
    }
    let open = attempts.last.map { $0.sentAt == nil } ?? false
    let row = QuizListRow(
      assessment_id: sample.aid, tries_left: sample.tries - attempts.count, can_answer: true, closed: false,
      has_open_try: open)
    return QuizListReply(ok: true, quizzes: [row])
  }

  func quiz(_ id: String, newTry: Bool, _ signedIn: SignedIn) throws(Refusal) -> QuizReply {
    guard let sample = try? DemoClass.quiz(), id == sample.aid else { throw Refusal(code: "not_found") }
    if attempts.isEmpty || (newTry && attempts.last?.sentAt != nil && attempts.count < sample.tries) {
      // Mixed as a new try mixes them, a passage's questions together.
      var units: [[String]] = []
      for q in sample.questions {
        if let p = q.passage?.id,
          let at = units.firstIndex(where: { first in sample.questions.first { $0.id == first[0] }?.passage?.id == p })
        {
          units[at].append(q.id)
        } else {
          units.append([q.id])
        }
      }
      attempts.append(
        Attempt(number: attempts.count + 1, order: units.shuffled().flatMap { $0 }, at: Date().formatted(.iso8601)))
    } else if newTry {
      throw Refusal(code: "no_tries_left")
    }
    let last = attempts[attempts.count - 1]
    let left = sample.tries - attempts.count
    let sent = last.sentAt != nil
    let byId = Dictionary(uniqueKeysWithValues: sample.questions.map { ($0.id, $0) })
    let questions = last.order.enumerated().compactMap { at, id -> QuizQuestion? in
      guard var q = byId[id] else { return nil }
      q.number = at + 1
      return q
    }
    return QuizReply(
      ok: true, quiz: QuizInfo(tries: sample.tries, tries_left: left, closed: false),
      _try: QuizTry(number: last.number, sent: sent, started_at: last.at, sent_at: last.sentAt, reopened: false),
      sent_tries: attempts.count { $0.sentAt != nil }, can_answer: !sent, can_try_again: sent && left > 0,
      questions: questions,
      answers: .init(json: last.answers.compactMapValues(\.data)),
      versions: .init(additionalProperties: Dictionary(uniqueKeysWithValues: questions.map { ($0.id, 1) })), changed: []
    )
  }

  func quizSave(_ id: String, question: String, _ answer: JSON?, version: Int?, _ signedIn: SignedIn) throws(Refusal)
    -> QuizSaveReply
  {
    guard var last = attempts.last else { throw Refusal(code: "not_found") }
    guard last.sentAt == nil else { throw Refusal(code: "sent") }
    last.answers[question] = answer
    attempts[attempts.count - 1] = last
    return QuizSaveReply(ok: true, question_id: question, saved_at: Date().formatted(.iso8601), version: 1, changed: [])
  }

  func quizSend(_ id: String, _ signedIn: SignedIn) throws(Refusal) -> QuizSendReply {
    guard let sample = try? DemoClass.quiz(), var last = attempts.last else { throw Refusal(code: "not_found") }
    guard last.sentAt == nil else { throw Refusal(code: "sent") }
    last.sentAt = Date().formatted(.iso8601)
    attempts[attempts.count - 1] = last
    let left = sample.tries - attempts.count
    return QuizSendReply(ok: true, _try: last.number, sent_at: last.sentAt, tries_left: left, can_try_again: left > 0)
  }

  func quizResult(_ id: String, _ signedIn: SignedIn) -> QuizResultReply { QuizResultReply(ok: true, returned: false) }
  /// Demo Mode's quiz never comes back, so nothing in it can be fixed.
  func quizFix(_ id: String, _ fixes: [QuizFixing], _ signedIn: SignedIn) throws(Refusal) {
    throw Refusal(code: "not_fixable")
  }

  func quizPicture(_ id: String, quiz: String, _ signedIn: SignedIn) throws(Refusal) -> (URL, String) {
    guard let sample = try? DemoClass.quiz(), sample.questions.contains(where: { $0.picture == id }) else {
      throw Refusal(code: "not_found")
    }
    return (URL(string: "demo:bean-trial")!, sample.picture.description)
  }

  // MARK: Handing in, kept here until Sign Out

  struct Handed {
    let submission: String, way: Way, files: [String], note: String?, writing: WireWritingBody?
    /// A file handed in as it is: its ending (pptx, xlsx…).
    var kept: String?
    let at = Date()
  }
  var started: [String: (Sending, [String])] = [:]
  var handed: [String: Handed] = [:]
  var drafts: [String: Draft] = [:]
  var pictures: [URL: Data] = [:]

  // Work Together, kept here until Sign Out (DemoServer+Groups.swift)
  var teams: [String: Team] = [:]
  var joinTries: [Date] = []
  // Reflections on feedback sent in Demo Mode, kept until Sign Out (DemoServer+Feedback.swift)
  var reflected: [String: Reflection] = [:]
  // Recordings made in Demo Mode, and each part's file on the device, kept until Sign Out (DemoServer+Recordings.swift)
  var recordings: [String: RecReply] = [:]
  var audio: [String: URL] = [:]
  /// Demo Mode's takes kept as they are recorded, and their pieces by link: in memory, never sent.
  var takes: [String: DemoTake] = [:]
  var takePieces: [URL: Data] = [:]

  /// Yes with nothing typed goes in. A wrong answer is counted as the server counts it.
  private func accept(_ proof: Proof) throws(Refusal) {
    let right =
      check == "password"
      ? proof.password == Self.password
      : proof == Proof() || proof.birthday == Self.birthday.iso || proof.studentNumber == Self.number
    if right { return }
    triesLeft -= 1
    throw triesLeft > 0 ? Refusal(code: "wrong_identity", triesLeft: triesLeft) : Refusal(code: "card_locked")
  }

  private func open(_ page: PageReply, token: String?) throws(Refusal) -> VerifyReply {
    let id = page.student.enrollment_id
    if !opened.contains(id) { opened.append(id) }
    return VerifyReply(ok: true, session_token: token, expires_at: nil, enrollment_id: id, classes: try classes())
  }

  private func classes() throws(Refusal) -> [OpenedClass] {
    try samples().filter { opened.contains($0.student.enrollment_id) }.map { page in
      OpenedClass(
        enrollment_id: page.student.enrollment_id, student: .init(first_name: page.student.first_name),
        course: .init(name: page.course.name, block: page.course.block),
        to_do: ClassPage(reply: page, today: .today).toDoCount)
    }
  }

  func samples() throws(Refusal) -> [PageReply] {
    do { return try DemoClass.replies(grading, recording: recordingSample, revising: revising) } catch {
      throw Refusal()
    }
  }
  private func sample(second: Bool) throws(Refusal) -> PageReply {
    let all = try samples()
    return second ? all[1] : all[0]
  }
}

/// A file at a Demo link: what was handed in here, a take's piece, or the sample's picture as a JPEG as wide as a
/// real page's.
extension DemoServer {
  /// One picture is drawn at a time: each test and screen can have a server of its own, and drawing on several threads
  /// at once stopped the app.
  private static let drawing = NSLock()

  func file(_ url: URL) throws(Refusal) -> Data {
    if let mine = pictures[url] { return mine }
    if let piece = takePieces[url] { return piece }
    guard let image = UIImage(named: url.absoluteString.replacing("demo:", with: "")) else { throw Refusal() }
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    let size = CGSize(width: 1275, height: 1275 * image.size.height / image.size.width)
    return Self.drawing.withLock {
      UIGraphicsImageRenderer(size: size, format: format).jpegData(withCompressionQuality: 0.85) { context in
        UIColor.white.setFill()
        context.fill(CGRect(origin: .zero, size: size))
        image.draw(in: CGRect(origin: .zero, size: size))
      }
    }
  }
}
