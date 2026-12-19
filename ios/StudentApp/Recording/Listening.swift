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

/// The whole recording played as one, part after part, only what of each is kept; `at` is the time across all of it.
@MainActor @Observable
final class WholePlayer {
  private(set) var at = 0
  private(set) var playing = false
  private struct Piece { let id: String, url: URL, from: Int, to: Int }
  private var parts: [Piece] = []
  private var index = 0
  private var player: AVPlayer?
  private var ticking: Any?
  private var ending: Task<Void, Never>?

  var total: Int { parts.reduce(0) { $0 + $1.to - $1.from } }

  func load(_ recording: [RecPart], links: [String: URL]) {
    stop()
    parts = recording.compactMap { part in
      guard let url = links[part.id] else { return nil }
      let (from, to) = Recording.span(part)
      return Piece(id: part.id, url: url, from: from, to: to)
    }
    at = 0
  }

  /// Where a part starts, across the whole.
  func start(of id: String) -> Int {
    var sum = 0
    for part in parts {
      if part.id == id { return sum }
      sum += part.to - part.from
    }
    return sum
  }

  func toggle() {
    if playing { pause() } else { play(from: at >= total ? 0 : at) }
  }

  func play(from ms: Int) {
    var left = max(0, ms)
    for (i, part) in parts.enumerated() {
      let length = part.to - part.from
      if left < length || i == parts.count - 1 { return open(i, into: min(left, length)) }
      left -= length
    }
  }

  func pause() {
    player?.pause()
    playing = false
  }

  func stop() {
    pause()
    if let ticking { player?.removeTimeObserver(ticking) }
    ending?.cancel()
    (player, ticking, ending) = (nil, nil, nil)
  }

  private func open(_ i: Int, into ms: Int) {
    stop()
    guard parts.indices.contains(i) else { return }
    index = i
    let part = parts[i]
    try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio)
    let item = AVPlayerItem(url: part.url)
    item.forwardPlaybackEndTime = CMTime(value: CMTimeValue(part.to), timescale: 1000)
    let made = AVPlayer(playerItem: item)
    made.seek(
      to: CMTime(value: CMTimeValue(part.from + ms), timescale: 1000), toleranceBefore: .zero, toleranceAfter: .zero)
    let offset = start(of: part.id) - part.from
    ticking = made.addPeriodicTimeObserver(forInterval: CMTime(value: 1, timescale: 4), queue: .main) {
      [weak self] time in
      MainActor.assumeIsolated { self?.at = offset + Int(time.seconds * 1000) }
    }
    ending = Task { [weak self] in
      for await _ in NotificationCenter.default.notifications(named: AVPlayerItem.didPlayToEndTimeNotification) {
        guard let self, self.player === made else { continue }
        if self.index + 1 < self.parts.count { self.open(self.index + 1, into: 0) } else { self.finish() }
        return
      }
    }
    made.play()
    (player, playing, at) = (made, true, offset + part.from + ms)
  }

  private func finish() {
    stop()
    at = total
  }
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
