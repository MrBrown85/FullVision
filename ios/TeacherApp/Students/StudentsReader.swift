import Foundation

/// The questions the Students tab asks the data layer. Each is one expression over the phone page's own functions
/// (`shared/calc.ts`, `shared/data-*.ts`), so a level, a word or an order is the web's. The scripts only gather and word
/// what those functions answer; Swift draws it.
@MainActor
enum StudentsReader {
  /// Puts the two readers in the engine, once for each engine.
  static let install = "(globalThis.FVSCards ||= \(cards), globalThis.FVSProfile ||= \(profile), true)"

  static func list(_ cid: String, sort: String) -> String {
    "FVSCards.list(\(Teacher.quote(cid)), \(Teacher.quote(sort)))"
  }

  static func profile(_ cid: String, _ sid: String, hidden: [String]) -> String {
    let ids = hidden.map(Teacher.quote).joined(separator: ", ")
    return "FVSProfile.profile(\(Teacher.quote(cid)), \(Teacher.quote(sid)), [\(ids)])"
  }

  static func returnAsk(_ cid: String, _ aid: String, _ sid: String) -> String {
    "FVSCards.returnAsk(\(Teacher.quote(cid)), \(Teacher.quote(aid)), \(Teacher.quote(sid)))"
  }

  static func returnNow(_ cid: String, _ aid: String, _ sid: String) -> String {
    "FVSCards.returnNow(\(Teacher.quote(cid)), \(Teacher.quote(aid)), \(Teacher.quote(sid)))"
  }
}
