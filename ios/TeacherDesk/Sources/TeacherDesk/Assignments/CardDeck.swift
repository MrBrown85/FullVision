import Observation
import TeacherKit

/// What plays the recordings of the page, one at a time. Each keeps its place until the page is left
/// (web/recording/deck.ts).
@MainActor @Observable
final class CardDeck {
  /// One recording. A group's is the same one, whichever of them it is read for.
  struct Reel {
    let cell: Door.Cell
    let sound: Rules.CardSound
  }
  struct All {
    let reels: [Reel]
    let at: Int
  }

  /// The one on. It stays on while it is paused.
  private(set) var reel: Reel?
  private(set) var isPlaying = false
  /// Listen to All: whose are left to hear, and which of them is on.
  private(set) var all: All?
  /// Why it can't be played.
  private(set) var failed = ""
  private(set) var ways: Rules.ListeningBar?
  private(set) var page: SoundPage?
  /// A recording has the keyboard, and the arrows.
  @ObservationIgnored var hasKeyboard = false

  /// Where the one on is, in milliseconds, and where each of the others was left.
  private var at = 0.0
  private var places: [Door.SoundPartId: Double] = [:]
  /// It is on in the page that plays, and not on its way there.
  @ObservationIgnored private var isIn = false
  @ObservationIgnored private var isComing = false
  @ObservationIgnored private var opening: Task<SoundPage?, Never>?
  private let desk: Desk

  init(_ desk: Desk) { self.desk = desk }

  /// No == on a recording: it stays the one on when a part is added to it, and is then drawn again with that part.
  func isOn(_ reel: Reel) -> Bool { self.reel?.sound.id == reel.sound.id }
  func time(of reel: Reel) -> Double { isOn(reel) ? at : places[reel.sound.id] ?? 0 }
  func isPlaying(_ reel: Reel) -> Bool { isPlaying && isOn(reel) }

  // MARK: Pressed

  /// A press on Play leaves Listen to All, unless it is the one that is on.
  func toggle(_ reel: Reel) {
    if isPlaying(reel) { return pause() }
    if !isOn(reel) { all = nil }
    play(reel)
  }

  func seek(_ reel: Reel, to at: Double) {
    let to = max(0, min(reel.sound.length, at))
    guard isOn(reel) else { return places[reel.sound.id] = to }
    self.at = to
    if isIn { page?.seek(to) }
  }

  /// A part of it, which plays.
  func play(_ reel: Reel, from at: Double) {
    seek(reel, to: at)
    if !isPlaying(reel) { toggle(reel) }
  }

  func pause() {
    page?.pause()
    isPlaying = false
  }

  func listen(to reels: [Reel]) { hear(reels, 0) }

  /// To the next. After the last it is over.
  func step() { if let all { hear(all.reels, all.at + 1) } }

  func closeAll() {
    pause()
    all = nil
  }

  /// One of Listen to All, from its start.
  private func hear(_ reels: [Reel], _ place: Int) {
    guard reels.indices.contains(place) else { return closeAll() }
    all = All(reels: reels, at: place)
    seek(reels[place], to: 0)
    play(reels[place])
  }

  /// The page is left.
  func close() {
    page?.close()
    (page, opening, reel, all, failed) = (nil, nil, nil, nil, "")
    (isPlaying, isIn, isComing) = (false, false, false)
  }

  // MARK: Its speed

  /// One speed for every recording, the Grader's too.
  func readWays() async { ways = try? await desk.door.rules.readListeningBar() }

  func nextSpeed() {
    guard let ways, let now = ways.speeds.firstIndex(where: { $0.speed == ways.speed }) else { return }
    var own = ways.own
    own.speed = ways.speeds[(now + 1) % ways.speeds.count].speed
    Task {
      try? await desk.door.rules.listeningSet(own)
      await readWays()
      page?.listen(own)
    }
  }

  // MARK: Playing

  private func play(_ reel: Reel) {
    failed = ""
    let isOn = isOn(reel)
    if !isOn {
      page?.pause()
      if let last = self.reel { places[last.sound.id] = at }
      (at, self.reel, isIn) = (places[reel.sound.id] ?? 0, reel, false)
    }
    isPlaying = true
    if isOn, isIn { page?.play() } else if !isOn || !isComing { put(reel) }
  }

  /// On its way it may be paused, moved, or changed for another.
  private func put(_ reel: Reel) {
    isComing = true
    Task {
      defer {
        if isOn(reel) {
          isComing = false
          if !isIn { isPlaying = false }
        }
      }
      let first = opening ?? Task { [desk] in await SoundPage.open(desk.resources) }
      opening = first
      let made = await first.value
      guard opening == first else { return }
      if made == nil { opening = nil }
      page = made
      guard isOn(reel) else { return }
      if ways == nil { await readWays() }
      guard let made, await made.open(reel.cell, isFirst: false, desk.door, isWanted: { self.isOn(reel) }) else {
        return
      }
      made.hear = { [weak self] in self?.hear($0, reel) }
      isIn = true
      if let ways { made.listen(ways.own) }
      if at > 0 { made.seek(at) }
      if isPlaying { made.play() }
    }
  }

  private func hear(_ heard: SoundPage.Heard, _ reel: Reel) {
    guard isOn(reel), isIn else { return }
    (at, isPlaying) = (heard.at, heard.isPlaying)
    if let words = heard.failed { (failed, isPlaying) = (words, false) }
    guard heard.hasEnded else { return }
    (at, isPlaying) = (0, false)
    step()
  }
}
