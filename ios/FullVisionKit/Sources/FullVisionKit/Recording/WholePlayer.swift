import AVFoundation
import Foundation
import Observation

/// A part of a recording: its id, and the first and last millisecond kept.
public struct RecordedPart: Equatable, Sendable {
  public let id: String
  public let from: Int
  public let to: Int

  public init(id: String, from: Int, to: Int) { (self.id, self.from, self.to) = (id, from, to) }
}

/// The whole recording played as one, part after part, only what of each is kept; `at` is the time across all of it.
@MainActor @Observable
public final class WholePlayer {
  public private(set) var at = 0
  public private(set) var playing = false
  public var rate: Float = 1 { didSet { if playing { player?.rate = rate } } }
  private struct Piece { let id: String, url: URL, from: Int, to: Int }
  private var parts: [Piece] = []
  private var index = 0
  private var player: AVPlayer?
  private var ticking: Any?
  private var ending: Task<Void, Never>?

  public var total: Int { parts.reduce(0) { $0 + $1.to - $1.from } }

  public init() {}

  /// `recording`: each part's id and the stretch of it that is kept. A part with no link is left out.
  public func load(_ recording: [RecordedPart], links: [String: URL]) {
    stop()
    parts = recording.compactMap { part in
      guard let url = links[part.id] else { return nil }
      return Piece(id: part.id, url: url, from: part.from, to: part.to)
    }
    at = 0
  }

  /// Where a part starts, across the whole.
  public func start(of id: String) -> Int {
    var sum = 0
    for part in parts {
      if part.id == id { return sum }
      sum += part.to - part.from
    }
    return sum
  }

  public func toggle() {
    if playing { pause() } else { play(from: at >= total ? 0 : at) }
  }

  public func play(from ms: Int) {
    var left = max(0, ms)
    for (i, part) in parts.enumerated() {
      let length = part.to - part.from
      if left < length || i == parts.count - 1 { return open(i, into: min(left, length)) }
      left -= length
    }
  }

  public func pause() {
    player?.pause()
    playing = false
  }

  public func stop() {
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
    made.defaultRate = rate
    made.play()
    (player, playing, at) = (made, true, offset + part.from + ms)
  }

  private func finish() {
    stop()
    at = total
  }
}
