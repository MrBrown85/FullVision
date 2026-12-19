import Foundation
import StudentAPI

/// Demo Mode's answers, made on the device as the web page makes them (s/app.ts): any code opens the sample card, and
/// Add Another Card opens the second sample class. Nothing is sent.
actor DemoServer: StudentServer {
  static let code = "P3R8WDK4"
  static let number = "1234567"
  static let password = "4821"
  static var birthday: Day { Day("\(Day.calendar.component(.year, from: Date()) - 13)-03-14")! }

  let grading: DemoClass.Grading
  let check: String
  private var opened: [String] = []
  private var triesLeft = 5

  /// `keeping`: the classes already open, when the sample's grading is changed.
  init(grading: DemoClass.Grading = .proficiency, check: String = "identity", keeping: [String] = []) {
    self.grading = grading
    self.check = check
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
        to_do: ClassPage(reply: page, today: .today).toDo.count)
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
