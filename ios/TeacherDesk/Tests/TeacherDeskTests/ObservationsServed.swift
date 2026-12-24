import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// A note the stand-in server's class has.
struct Note {
  let text: String
  let type: String
  let minute: Int
  init(_ text: String, type: String = "strength", minute: Int = 0) {
    (self.text, self.type, self.minute) = (text, type, minute)
  }
}

/// `until`, saying which line ran out of time.
@MainActor
func soon(_ at: SourceLocation = #_sourceLocation, _ isSo: () async throws -> Bool) async throws {
  for _ in 0..<1000 {
    if try await isSo() { return }
    try await Task.sleep(for: .milliseconds(20))
  }
  Issue.record("It never came.", sourceLocation: at)
}

/// The page by itself, on a model the test holds: a wait asks the model, not a window full of notes.
@MainActor
func alone(_ desk: Desk) throws -> (PageInWindow, ObservationsModel) {
  let model = ObservationsModel(desk, try #require(desk.classId))
  return (PageInWindow(desk, showing: ObservationsFeed(model: model)), model)
}

extension OneMac {
  /// The stand-in server's class with these notes, each about the next of its students. `total` when it has older ones.
  func serve(_ notes: [Note], hasOther: Bool = false, total: Int? = nil) throws {
    let one = try OneClassChanged()
    let rows = try rows(notes)
    let kept = try Data(contentsOf: OneMac.pack.appending(path: "answers.json"))
    let answers = try #require(JSONSerialization.jsonObject(with: kept) as? [String: Any])
    var bundle = try #require(answers["get_class_bundle"] as? [String: Any])
    let served: [String: Any] = ["observations": rows, "follow_ups": [Any](), "total": total ?? rows.count]
    bundle["observations"] = served
    server.answer("get_class_bundle", bundle)
    server.answer("list_teacher_courses", [one.course] + (hasOther ? [one.another(2, "Another Class")] : []))
  }

  func rows(_ notes: [Note], from: Int = 0) throws -> [[String: Any]] {
    let students = try OneClassChanged().list("students").compactMap { $0["enrollment_id"] }
    let start = Date(timeIntervalSince1970: 1_796_148_000)
    return notes.enumerated().map { index, note in
      let time = start.addingTimeInterval(Double(note.minute) * 60).ISO8601Format()
      return [
        "id": String(format: "0b000000-0000-4000-8000-%012d", from + index), "body": note.text,
        "sentiment": note.type, "created_at": time, "observed_at": time,
        "enrollment_ids": [students[index % students.count]],
      ]
    }
  }
}
