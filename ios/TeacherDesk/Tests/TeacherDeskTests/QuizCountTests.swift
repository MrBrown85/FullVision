import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Quiz answers waiting to be graded, which don't come with the class: a page that counts them asks for them.
@MainActor
struct QuizCountTests {
  private let mac: OneMac
  private let one: QuizClass

  init() throws {
    mac = try OneMac()
    one = try QuizClass(mac)
  }

  // Once the class is here, and again while the page stays open: two minutes on, at the next change.
  @Test func theGradebookCountsQuizAnswers() async throws {
    let desk = try await mac.signedIn()
    mac.server.hold("get_class_bundle")
    let next = try #require(desk.classes.map(\.id).first { $0 != desk.classId })
    let opening = Task { await desk.openClass(next) }
    try await until { desk.classId == next && desk.isLocked }
    let page = try await GradebookWindow(desk)
    defer { page.close() }
    #expect(page.sheet?.rows.isEmpty != false)
    mac.server.letGo("get_class_bundle")
    await opening.value
    try await until { page.sheet?.waiting == 1 }
    #expect(page.sheet?.waiting == 1)
    let reads = mac.server.count("list_quiz_tries")
    #expect(reads == 1)

    one.sent(by: 2)
    try await one.level(1, desk)
    try await until { page.sheet?.rows.last?.marks.first?.shown.level == 1 }
    try await Task.sleep(for: .milliseconds(600))
    #expect(mac.server.count("list_quiz_tries") == reads)  // read less than two minutes ago
    _ = try await desk.door.engine.call("(now => void (Date.now = () => now() + 130000))(Date.now)")
    try await one.level(2, desk)
    try await until { page.sheet?.waiting == 2 }
    #expect(page.sheet?.waiting == 2)
    #expect(mac.server.count("list_quiz_tries") == reads + 1)
  }
}

extension Rules.Sheet {
  /// The count on To Grade.
  fileprivate var waiting: Double? { shows.first { $0.id == .toGrade }?.count }
}

/// Two classes of five students whose one piece of work is a quiz, with nothing scored. One student has sent it.
@MainActor
private struct QuizClass {
  private let mac: OneMac
  private let students: [String]
  private let work: String
  private let criterion: String

  init(_ mac: OneMac) throws {
    self.mac = mac
    var one = try OneClassChanged()
    let quiz = try #require(one.list("assessments").first)
    one.book["assessments"] = [quiz]
    for name in ["score_rows", "tag_rows"] { one.book[name] = [Any]() }
    one.course.merge(["student_page_enabled": true, "return_grades": "on_return", "send_work": true]) { $1 }
    one.serve(mac, others: [one.another(2, "Another Class")])
    students = one.list("students").compactMap { $0["enrollment_id"] as? String }
    work = try #require(quiz["id"] as? String)
    criterion = try #require((quiz["tag_ids"] as? [String])?.first)
    mac.server.answer("list_quiz", quizAnswer)
    sent(by: 1)
  }

  private static let (question, right, wrong) = (
    "e0000000-0000-4000-8000-000000000801", "e0000000-0000-4000-8000-000000000802",
    "e0000000-0000-4000-8000-000000000803"
  )

  private var quizAnswer: [String: Any] {
    let question: [String: Any] = [
      "id": Self.question, "position": 1, "kind": "choice", "prompt": "Which?", "multiple": false, "points": 1,
      "choices": [["id": Self.right, "text": "This"], ["id": Self.wrong, "text": "That"]], "tag_id": criterion,
      "answered": true, "key": ["answer": [Self.right]],
    ]
    let quiz: [String: Any] = [
      "tries": 1, "counts": "best", "shows": "answers", "add_total": false, "after_due": "keep",
    ]
    return ["quiz": quiz, "questions": [question], "archived": [Any]()]
  }

  /// The first `count` students have sent it.
  func sent(by count: Int) {
    let sent = students.prefix(count).map { student -> [String: Any] in
      let order: [String: Any] = [
        "questions": [Self.question], "choices": [Self.question: [Self.right, Self.wrong]],
      ]
      let answer: [String: Any] = [
        "question_id": Self.question, "answer": [Self.right], "saved_at": "2026-12-02T18:04:00Z",
      ]
      let attempt: [String: Any] = [
        "attempt_id": student.replacing("e0000000", with: "e1000000"), "try": 1, "question_order": order,
        "started_at": "2026-12-02T18:00:00Z", "sent_at": "2026-12-02T18:05:00Z", "answers": [answer],
      ]
      return ["enrollment_id": student, "sent": 1, "in_progress": false, "reopened": false, "tries": [attempt]]
    }
    mac.server.answer("list_quiz_tries", ["students": sent])
  }

  /// A change on the page: a level for the last student in the list, who has not sent it.
  func level(_ level: Int, _ desk: Desk) async throws {
    let (classId, id) = (try #require(desk.classId), Door.AssessmentId(rawValue: work))
    let student = try #require(try await desk.door.readStudents(classId, order: .lastName).last)
    let row = try #require(try await desk.door.readAssessments(classId).first?.rows.first)
    let cell = Door.Cell(classId: classId, studentId: student.id, assessmentId: id)
    let isSaved = try await desk.door.setLevel(cell, rowId: row.id, level: Door.Level(level: level, plusMinus: 0)).saved
    #expect(isSaved)
  }
}
