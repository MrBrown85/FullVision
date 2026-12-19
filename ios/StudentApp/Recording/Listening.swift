import FullVisionKit
import AVFoundation
import Foundation
import Observation
import StudentAPI

/// A returned recording's feedback (s/rec-feedback.ts, s/rec-card-model.ts): the teacher's comments at their moments,
/// the level-click marks apart, and where each criterion's ▶ plays from.
struct RecFeedback: Equatable {
  let comments: [RecComment]
  let marks: [RecComment]
  let criteria: [RecCriterion]

  init(_ reply: RecFeedbackReply) {
    let all = reply.comments.sorted { $0.at < $1.at }
    let isMark: (RecComment) -> Bool = {
      ($0.id.hasPrefix("mk-") || $0.mark == true) && ($0.text ?? "").trimmingCharacters(in: .whitespaces).isEmpty
    }
    (comments, marks, criteria) = (all.filter { !isMark($0) }, all.filter(isMark), reply.criteria)
  }

  /// A criterion's moment: its mark, else its first comment.
  func moment(_ criterion: String) -> Int? {
    let at = (marks.first { $0.crit == criterion } ?? comments.first { $0.crit == criterion })?.at
    return at.map { Int($0) }
  }
  /// The comment under the playhead: the last at or before it.
  func active(at ms: Int) -> RecComment? { comments.last { Int($0.at) <= ms } }
  func name(_ criterion: String?) -> String { criteria.first { $0.id == criterion }?.name ?? "" }

  /// The comments that fall in one part, given where it starts and how long it plays.
  func on(_ from: Int, _ length: Int, last: Bool) -> [RecComment] {
    comments.filter { Int($0.at) >= from && (Int($0.at) < from + length || (last && Int($0.at) <= from + length)) }
  }

  /// "2 Comments", "1 Comment", "No Comments".
  static func count(_ n: Int) -> String { n == 0 ? "No Comments" : n == 1 ? "1 Comment" : "\(n) Comments" }
}

extension Recording {
  /// The teacher's comments, asked for once the recording is back.
  func readFeedback() async -> RecFeedback? {
    guard let me = session.signedIn else { return nil }
    guard let reply = try? await session.server.recFeedback(piece, me) else { return nil }
    return RecFeedback(reply)
  }

  /// The links to every part's file, for the whole player.
  func links() async -> [String: URL] {
    guard let me = session.signedIn else { return [:] }
    return (try? await session.server.recLinks(piece, me)) ?? [:]
  }
}

extension WholePlayer {
  /// The recording's parts, each with the stretch of it that is kept.
  func load(_ recording: [RecPart], links: [String: URL]) {
    load(
      recording.map { part in
        let (from, to) = Recording.span(part)
        return RecordedPart(id: part.id, from: from, to: to)
      }, links: links)
  }
}
