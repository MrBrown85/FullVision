import Foundation
import StudentAPI
import UIKit

/// Demo Mode's answers, made on the device as the web page makes them (s/app.ts): any code opens the sample card, and
/// Add Another Card opens the second sample class. Nothing is sent.
actor DemoServer: StudentServer {
  static let code = "P3R8WDK4"
  static let number = "1234567"
  static let password = "4821"
  static var birthday: Day { Day("\(Day.calendar.component(.year, from: Date()) - 13)-03-14")! }

  let grading: DemoClass.Grading
  let revising: Bool
  let check: String
  private var opened: [String] = []
  private var triesLeft = 5

  /// `keeping`: the classes already open, when the sample's grading is changed.
  init(
    grading: DemoClass.Grading = .proficiency, revising: Bool = false, check: String = "identity", keeping: [String] = []
  ) {
    (self.grading, self.revising, self.check) = (grading, revising, check)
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
    guard opened.contains(signedIn.enrollment), var page = try samples().first(where: { $0.student.enrollment_id == signedIn.enrollment })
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

  // MARK: Bulletins, the first class's alone, with what was seen and chosen kept here until Sign Out

  private var saw: [String: String] = [:]
  private var reactions: [String: String?] = [:]

  func bulletins(_ signedIn: SignedIn) throws(Refusal) -> BulletinsReply {
    guard var reply = try? DemoClass.bulletins() else { throw Refusal() }
    // A sample from later today is five minutes old, as on the web page.
    let latest = Date(timeIntervalSinceNow: -300)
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
      if let sent = answered[reply.questionnaires[at].id] { (reply.questionnaires[at].state, reply.questionnaires[at].sent_at) = ("sent", sent) }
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
    guard signedIn.enrollment == opened.first, let sample = try? DemoClass.quiz() else { return QuizListReply(ok: true, quizzes: []) }
    let open = attempts.last.map { $0.sentAt == nil } ?? false
    let row = QuizListRow(
      assessment_id: sample.aid, tries_left: sample.tries - attempts.count, can_answer: true, closed: false, has_open_try: open)
    return QuizListReply(ok: true, quizzes: [row])
  }

  func quiz(_ id: String, newTry: Bool, _ signedIn: SignedIn) throws(Refusal) -> QuizReply {
    guard let sample = try? DemoClass.quiz(), id == sample.aid else { throw Refusal(code: "not_found") }
    if attempts.isEmpty || (newTry && attempts.last?.sentAt != nil && attempts.count < sample.tries) {
      // Mixed as a new try mixes them, a passage's questions together.
      var units: [[String]] = []
      for q in sample.questions {
        if let p = q.passage?.id, let at = units.firstIndex(where: { first in sample.questions.first { $0.id == first[0] }?.passage?.id == p }) {
          units[at].append(q.id)
        } else {
          units.append([q.id])
        }
      }
      attempts.append(Attempt(number: attempts.count + 1, order: units.shuffled().flatMap { $0 }, at: Date().formatted(.iso8601)))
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
      sent_tries: attempts.count { $0.sentAt != nil }, can_answer: !sent, can_try_again: sent && left > 0, questions: questions,
      answers: .init(json: last.answers.compactMapValues(\.data)),
      versions: .init(additionalProperties: Dictionary(uniqueKeysWithValues: questions.map { ($0.id, 1) })), changed: [])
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

  func quizPicture(_ id: String, quiz: String, _ signedIn: SignedIn) throws(Refusal) -> (URL, String) {
    guard let sample = try? DemoClass.quiz(), sample.questions.contains(where: { $0.picture == id }) else {
      throw Refusal(code: "not_found")
    }
    return (URL(string: "demo:bean-trial")!, sample.picture.description)
  }

  /// What was handed in here, or the sample's picture as a JPEG as wide as a real page's.
  func file(_ url: URL) throws(Refusal) -> Data {
    if let mine = pictures[url] { return mine }
    guard let image = UIImage(named: url.absoluteString.replacing("demo:", with: "")) else { throw Refusal() }
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    let size = CGSize(width: 1275, height: 1275 * image.size.height / image.size.width)
    return UIGraphicsImageRenderer(size: size, format: format).jpegData(withCompressionQuality: 0.85) { context in
      UIColor.white.setFill()
      context.fill(CGRect(origin: .zero, size: size))
      image.draw(in: CGRect(origin: .zero, size: size))
    }
  }

  // MARK: Handing in, kept here until Sign Out

  private struct Handed {
    let submission: String, way: Way, files: [String], note: String?, writing: WritingBody?
    let at = Date()
  }
  private var started: [String: (Sending, [String])] = [:]
  private var handed: [String: Handed] = [:]
  private var drafts: [String: Draft] = [:]
  private var pictures: [URL: Data] = [:]

  private func sampleWork() throws(Refusal) -> DemoClass.Sample {
    do { return try DemoClass.sample(revising: revising) } catch { throw Refusal() }
  }

  func work(_ signedIn: SignedIn) throws(Refusal) -> WorkReply {
    var reply = try sampleWork().work
    let titles = try samples().flatMap(\.assessments).reduce(into: [:]) { $0[$1.id] = $1.title }
    for at in reply.assessments.indices {
      let piece = reply.assessments[at]
      guard let mine = handed[piece.id] else { continue }
      // The poster's teacher has started on it, as on the web page.
      let grading = titles[piece.id] == "Disease Research Poster"
      reply.assessments[at].sent = SentWork(
        submission_id: mine.submission, sent_at: mine.at.formatted(.iso8601), sent_by: "student", on_paper: false,
        is_late: piece.late_now, note: mine.note, pages: mine.files.count, grading: grading, can_change: !grading && piece.open,
        writing: mine.writing?.words.count)
    }
    return reply
  }

  func feedback(_ signedIn: SignedIn) throws(Refusal) -> FeedbackReply {
    var reply = try sampleWork().feedback
    for at in reply.assessments.indices where handed[reply.assessments[at].id]?.way == .revision {
      reply.assessments[at].revision?.state = "sent"
      reply.assessments[at].revision?.revision_version = 2
    }
    return reply
  }

  func start(_ sending: Sending, _ signedIn: SignedIn) throws(Refusal) -> StartReply {
    // The same request again is the same send, as the server has it.
    let files = started[sending.request]?.1 ?? sending.pages.map { _ in UUID().uuidString }
    started[sending.request] = (sending, files)
    if files.isEmpty { _ = try finish(sending.way, sending.request, files: [], signedIn) }
    return StartReply(
      ok: true, submission_id: sending.request, state: files.isEmpty ? "sent" : "sending",
      files: files.enumerated().map { at, id in
        UploadLink(file_id: id, page: at + 1, upload_url: "demo:mine/\(id)", thumb_upload_url: "demo:mine/\(id)-thumb")
      })
  }

  /// Slow enough to see, as a real one is.
  func put(_ jpeg: Data, at url: URL) async throws(Refusal) {
    try? await Task.sleep(for: .milliseconds(250))
    pictures[url] = jpeg
  }

  func finish(_ way: Way, _ submission: String, files: [String], _ signedIn: SignedIn) throws(Refusal) -> FinishReply {
    guard let (sending, _) = started.removeValue(forKey: submission) else { throw Refusal(code: "not_found") }
    let mine = Handed(
      submission: submission, way: way, files: files, note: sending.note,
      writing: sending.draft == nil ? nil : drafts.removeValue(forKey: sending.piece)?.body)
    handed[sending.piece] = mine
    return FinishReply(ok: true, submission_id: submission, sent_at: mine.at.formatted(.iso8601), late: false, pages: files.count)
  }

  func unsend(_ piece: String, revision: Bool, _ signedIn: SignedIn) {
    guard let mine = handed.removeValue(forKey: piece) else { return }
    if let writing = mine.writing, drafts[piece] == nil { drafts[piece] = Draft(body: writing, rev: 1) }
  }

  /// The sample's returned lab has one page in.
  func ownPages(_ piece: String, _ signedIn: SignedIn) throws(Refusal) -> [WorkFile] {
    let sample = try sampleWork().work.assessments.first { $0.id == piece }?.sent
    let first = sample.map {
      WorkFile(
        file_id: "sample", submission_id: $0.submission_id, version: 1, page: 1, url: "demo:cell-lab-cece-1",
        thumb_url: "demo:cell-lab-cece-1")
    }
    guard let mine = handed[piece] else { return [first].compactMap(\.self) }
    return [first].compactMap(\.self)
      + mine.files.enumerated().map { at, id in
        WorkFile(
          file_id: id, submission_id: mine.submission, version: first == nil ? 1 : 2, page: at + 1, url: "demo:mine/\(id)",
          thumb_url: "demo:mine/\(id)-thumb")
      }
  }

  func writing(_ piece: String, _ signedIn: SignedIn) -> WritingReply {
    let sent = handed[piece].flatMap { mine in
      mine.writing.map { SentWriting(submission_id: mine.submission, version: mine.way == .revision ? 2 : 1, body: $0) }
    }
    return WritingReply(ok: true, draft: drafts[piece], sent: [sent].compactMap(\.self))
  }

  func save(_ body: WritingBody, over rev: Int, for piece: String, _ signedIn: SignedIn) -> Int {
    drafts[piece] = Draft(body: body, rev: rev + 1)
    return rev + 1
  }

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

  private func samples() throws(Refusal) -> [PageReply] {
    do { return try DemoClass.replies(grading) } catch { throw Refusal() }
  }
  private func sample(second: Bool) throws(Refusal) -> PageReply {
    let all = try samples()
    return second ? all[1] : all[0]
  }
}
