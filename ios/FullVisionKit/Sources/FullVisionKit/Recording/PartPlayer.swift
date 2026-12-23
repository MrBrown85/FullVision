import AVFoundation
import Foundation
import Observation

/// Plays a part, only what of it is kept, skipping a stretch cut from the middle; or every part in a row, Play All
/// (s/rec-home.ts). The server's links last a minute, so each part asks for a new one as its turn comes.
@MainActor @Observable
public final class PartPlayer {
  /// What is playing: a part's id, "all", or "saved" for Recording Stopped.
  public private(set) var playing: String?
  /// The part sounding now, while Play All goes through them.
  public private(set) var sounding: String?
  private var player: AVPlayer?
  private var watching: Any?
  private var failing: NSKeyValueObservation?
  private var ending: Task<Void, Never>?
  private var finished: CheckedContinuation<Void, Never>?
  private var spans: [(Int, Int)] = []

  public init() {}

  /// One part, from `from` to `to` milliseconds in.
  public func play(_ id: String, _ url: URL, from: Int, to: Int) { play(id, url, spans: [(from, to)]) }

  /// One part, each kept stretch in turn.
  public func play(_ id: String, _ url: URL, spans: [(Int, Int)]) {
    stop()
    playing = id
    Task { await sound(url, spans) }
  }

  /// Every part in a row: `link` answers each one's file as its turn comes, or nil to stop there.
  public func playAll(_ parts: [(id: String, spans: [(Int, Int)])], link: @escaping (String) async -> URL?) {
    stop()
    playing = "all"
    Task {
      for part in parts {
        guard playing == "all", let url = await link(part.id), playing == "all" else { break }
        sounding = part.id
        await sound(url, part.spans)
      }
      if playing == "all" { stop() }
    }
  }

  public func stop() {
    let was = finished
    finished = nil
    tidy()
    (playing, sounding, spans) = (nil, nil, [])
    was?.resume()
  }

  /// Plays `spans` of the file and returns when they have played or the player stopped.
  private func sound(_ url: URL, _ spans: [(Int, Int)]) async {
    guard let first = spans.first else { return }
    try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio)
    try? AVAudioSession.sharedInstance().setActive(true)
    tidy()
    let made = AVPlayer(url: url)
    (player, self.spans) = (made, spans)
    await made.seek(to: Self.time(first.0), toleranceBefore: .zero, toleranceAfter: .zero)
    guard player === made else { return }
    // A tenth of a second at a time: at the end of a stretch, on to the next, or done.
    watching = made.addPeriodicTimeObserver(forInterval: CMTime(value: 1, timescale: 20), queue: .main) {
      [weak self] now in MainActor.assumeIsolated { self?.reached(Int(now.seconds * 1000), made) }
    }
    failing = made.currentItem?.observe(\.status) { item, _ in
      guard item.status == .failed else { return }
      Task { @MainActor [weak self] in self?.done(made) }
    }
    ending = Task { [weak self] in
      for await _ in NotificationCenter.default.notifications(named: AVPlayerItem.didPlayToEndTimeNotification) {
        self?.done(made)
        return
      }
    }
    made.play()
    await withCheckedContinuation { finished = $0 }
  }

  private func reached(_ ms: Int, _ made: AVPlayer) {
    guard player === made, let span = spans.first, ms >= span.1 else { return }
    spans.removeFirst()
    if let next = spans.first {
      made.seek(to: Self.time(next.0), toleranceBefore: .zero, toleranceAfter: .zero)
    } else {
      done(made)
    }
  }

  /// This file is done: the next part plays, or the player stops.
  private func done(_ made: AVPlayer) {
    guard player === made else { return }
    tidy()
    if playing != "all" { playing = nil }
    let was = finished
    finished = nil
    was?.resume()
  }

  private func tidy() {
    if let watching { player?.removeTimeObserver(watching) }
    player?.pause()
    ending?.cancel()
    failing?.invalidate()
    (player, watching, ending, failing) = (nil, nil, nil, nil)
  }

  private static func time(_ ms: Int) -> CMTime { CMTime(value: CMTimeValue(ms), timescale: 1000) }
}
