import Foundation

/// The questions the Students tab asks the data layer: each is one call to `scripts/teacher-pack/students.mjs`, which answers with the
/// phone page's own functions (`shared/calc.ts`, `teacher-mobile/grade-photos.ts`, `shared/obs-card.ts` and the rest),
/// so a level, a word or an order is the web's. Swift draws what comes back.
@MainActor
enum StudentsReader {
  static func list(_ cid: String, sort: String) -> String {
    "Students.list(\(Teacher.quote(cid)), \(Teacher.quote(sort)))"
  }

  static func profile(_ cid: String, _ sid: String, hidden: [String]) -> String {
    let ids = hidden.map(Teacher.quote).joined(separator: ", ")
    return "Students.profile(\(Teacher.quote(cid)), \(Teacher.quote(sid)), [\(ids)])"
  }

  static func returnAsk(_ cid: String, _ aid: String, _ sid: String) -> String {
    "Students.returnAsk(\(Teacher.quote(cid)), \(Teacher.quote(aid)), \(Teacher.quote(sid)))"
  }

  static func returnNow(_ cid: String, _ aid: String, _ sid: String) -> String {
    "Students.returnNow(\(Teacher.quote(cid)), \(Teacher.quote(aid)), \(Teacher.quote(sid)))"
  }
}
