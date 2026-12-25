import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Two classes of five students whose one piece of work is a quiz, with nothing scored. One student has sent it.
@MainActor
struct QuizClass {
  private let mac: OneMac
  private let students: [String]
  let work: String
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
}
