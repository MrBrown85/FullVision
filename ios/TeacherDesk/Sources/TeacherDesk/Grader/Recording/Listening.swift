import Foundation
import Observation
import TeacherKit

/// The recording that is open: its sound, where it is, and the comments made at its moments. What each press means and
/// keeps is the page rules' (features/grader/model/listenSession.ts).
@MainActor @Observable
final class Listening {
  private(set) var shown: Rules.ListeningShown?
  private(set) var ways: Rules.ListeningBar?
  private(set) var words: Rules.WordsShown?
  private(set) var isPlaying = false
  /// In milliseconds from its start, as every time here is.
  private(set) var at = 0.0
  /// Where the teacher left it, while that is said.
  private(set) var resumed: Double?
  private(set) var loop: Rules.Loop?
  /// Why it can't be played.
  private(set) var failed = ""
  /// A comment is being added here, and its criterion is asked.
  var asking: Double?
  /// One just added: its box has the keyboard.
  private(set) var newest: Door.MomentId?
  /// What is typed, until it is saved.
  private(set) var typed: [Door.MomentId: String] = [:]
  var showsKeys = false
  /// The students' transcript or the teacher's, where there are two.
  var picked: Rules.TranscriptKind? { didSet { Task { await readWords() } } }
  private(set) var sound: SoundPage?

  /// It has played to its end.
  @ObservationIgnored var hasEnded: () -> Void = {}
  @ObservationIgnored private var cell: Door.Cell?
  @ObservationIgnored private var opened = ""
  @ObservationIgnored private var playsSoon = false
  @ObservationIgnored private var kept = 0.0
  @ObservationIgnored private var saving: Task<Void, Never>?
  @ObservationIgnored private var order = ReadOrder()
  /// The page that plays, on its way. One, however often it is asked for: the pane has the first in the window.
  @ObservationIgnored private var opening: Task<SoundPage?, Never>?
  private let desk: Desk
  private var rules: Rules { desk.door.rules }

  init(_ desk: Desk) { self.desk = desk }

  var isLooping: Bool { loop?.to != nil }
  var length: Double { shown?.card?.length ?? 0 }

  // MARK: Opening

  /// The page as it now is. The same recording stays open, with what is typed in it.
  func follow(_ page: Rules.GraderShown) async {
    guard page.work?.recording != nil else { return await close() }
    let read = order.start()
    if cell != page.workCell || shown?.isFirst != page.work?.isFirst { await leave() }
    let now = try? await rules.listenOpened(page.workCell, isFirst: page.work?.isFirst == true)
    guard order.take(read), let now = now ?? nil else { return }
    cell = page.workCell
    let isAnother = now.key != opened
    shown = now
    ways = try? await rules.readListeningBar()
    if isAnother {
      opened = now.key
      (typed, newest, asking, loop, failed) = ([:], nil, nil, nil, "")
      (at, kept, isPlaying) = (now.resumed, now.resumed, false)
      resumed = now.resumed > 0 ? now.resumed : nil
      await openSound(now)
      saveSoon()
    }
    await readWords()
  }

  private func openSound(_ now: Rules.ListeningShown) async {
    guard let cell, now.card != nil else { return }
    if sound == nil {
      let first = opening ?? Task { [desk] in await SoundPage.open(desk.resources) }
      opening = first
      let made = await first.value
      if opening == first { (sound, opening) = (made, nil) }
    }
    guard let sound, let play = try? await desk.door.readSound(cell, isFirst: now.isFirst), !play.isEmpty else {
      return
    }
    let door = desk.door
    sound.file = { part in
      let part = Door.SoundPartId(rawValue: part)
      guard let address = (try? await door.openSound(cell, isFirst: now.isFirst, partId: part)) ?? nil else {
        return nil
      }
      let data = door.take(address)
      try? await door.letSoundGo(address)
      return data
    }
    sound.hear = { [weak self] in self?.hear($0) }
    sound.open(play)
    if let ways { sound.listen(ways.own) }
    if now.resumed > 0 { sound.seek(now.resumed) }
    if playsSoon { self.play() }
  }

  /// Leaving stops it, keeps its place, and saves what is left to save.
  func leave() async {
    guard shown != nil else { return }
    playsSoon = false
    sound?.pause()
    try? await rules.listenStopped(at)
    saving?.cancel()
    try? await rules.momentsSaved()
  }

  func close() async {
    await leave()
    sound?.close()
    opening = nil
    (sound, shown, words, cell, opened, isPlaying) = (nil, nil, nil, nil, "", false)
  }

  // MARK: Playing

  private func hear(_ heard: SoundPage.Heard) {
    let was = isPlaying
    (at, isPlaying) = (heard.at, heard.isPlaying)
    if let words = heard.failed { (failed, isPlaying) = (words, false) }
    // "Resumed at 5:06" goes once it is well on from there.
    if let resumed, abs(at - resumed) > 10_000 { self.resumed = nil }
    if (was && !isPlaying) || abs(at - kept) > 2000 {
      kept = at
      Task { try? await rules.listenStopped(at) }
    }
    if heard.hasEnded { hasEnded() }
  }

  func toggle() {
    if isPlaying { sound?.pause() } else { play() }
  }

  private func play() {
    failed = ""
    // Pressed before the sound is here, it plays once it is.
    playsSoon = sound == nil
    sound?.play()
  }

  /// Somewhere the teacher asked for.
  func go(to at: Double, plays: Bool) {
    resumed = nil
    let to = max(0, min(length, at))
    self.at = to
    sound?.seek(to)
    if plays { play() }
  }

  func jump(_ way: Double) { go(to: at + way * (ways?.jump ?? 0), plays: false) }

  func start(of part: Door.SoundPartId) -> Double {
    let parts = shown?.card?.parts ?? []
    return parts.prefix { $0.id != part }.reduce(0) { $0 + $1.length }
  }
  func play(_ part: Door.SoundPartId) { go(to: start(of: part), plays: true) }
  /// The place of the part it is at.
  var partAt: Int {
    let parts = shown?.card?.parts ?? []
    var end = 0.0
    let place = parts.firstIndex { part in
      end += part.length
      return at < end
    }
    return place ?? max(0, parts.count - 1)
  }

  /// From its banner, which goes for good.
  func playAdded() {
    guard let part = shown?.added else { return }
    change { try await $0.addedPlayed() }
    play(part.id)
  }

  /// A pin rested on plays a few seconds of it, then goes back.
  func preview(_ at: Double) {
    guard let ways else { return }
    sound?.preview(from: max(0, at - ways.before), to: min(length, at + ways.after))
  }

  func nextLoop() {
    Task {
      loop = (try? await rules.nextLoop(loop, at: at)) ?? nil
      if let loop, let to = loop.to {
        sound?.loop((loop.from, to))
        sound?.seek(loop.from)
      } else {
        sound?.loop(nil)
      }
    }
  }
  func endLoop() {
    loop = nil
    sound?.loop(nil)
  }

  func listen(_ change: (inout Rules.ListeningWays) -> Void) {
    guard var ways = ways?.own else { return }
    change(&ways)
    listen { try await $0.listeningSet(ways) }
  }
  func speed(isFaster: Bool) { listen { try await $0.speedStepped(isFaster) } }

  private func listen(_ keep: @escaping (Rules) async throws -> Void) {
    Task {
      try? await keep(rules)
      ways = try? await rules.readListeningBar()
      if let ways { sound?.listen(ways.own) }
    }
  }

  /// "5:06".
  func clock(_ at: Double) async -> String { (try? await rules.clockOf(at)) ?? "" }

  // MARK: Comments

  private static func newId() -> Door.MomentId { Door.MomentId(rawValue: UUID().uuidString.lowercased()) }

  private func change(_ does: @escaping (Rules) async throws -> Void) {
    Task {
      try? await does(rules)
      if let now = (try? await rules.listeningShown()) ?? nil, now.key == opened { shown = now }
      await readWords()
    }
    saveSoon()
  }

  private func saveSoon() {
    saving?.cancel()
    saving = Task {
      try? await Task.sleep(for: .milliseconds(600))
      if !Task.isCancelled { try? await rules.momentsSaved() }
    }
  }

  /// Asks which criterion first, and then its box has the keyboard. With no rubric it asks nothing.
  func ask(at time: Double? = nil, hasRows: Bool) {
    guard let shown, !shown.isFirst, !shown.isFull else { return }
    if asking != nil { return asking = nil }
    if hasRows { asking = time ?? at } else { add(at: time ?? at, on: nil) }
  }

  func add(at time: Double, on row: Door.RowId?, _ text: String = "") {
    let id = Self.newId()
    asking = nil
    newest = text.isEmpty ? id : nil
    change { try await $0.momentMade(Rules.NewMoment(id: id, at: time, rowId: row, text: text)) }
  }

  func text(of moment: Rules.MomentLine) -> String { typed[moment.id] ?? moment.text }
  func type(_ text: String, in moment: Door.MomentId) {
    typed[moment] = text
    change { try await $0.momentTyped(moment, text: text) }
  }
  /// Its box is left.
  func left(_ moment: Door.MomentId) {
    if newest == moment { newest = nil }
    change { try await $0.momentLeft(moment) }
  }
  func remove(_ moment: Door.MomentId) { change { try await $0.momentRemoved(moment) } }

  /// A level was picked, so comments moved from the first sending are saved. One given while it plays marks its criterion
  /// with that moment.
  func hears(levelOn row: Door.RowId, isGiven: Bool) {
    guard shown != nil else { return }
    let marks = isGiven && isPlaying
    change { [at] in
      try await $0.recordingGraded()
      if marks { try await $0.levelHeard(row, at: at, newId: Self.newId()) }
    }
  }

  // MARK: The transcript

  func readWords() async {
    let now = (try? await rules.readWords(picked)) ?? nil
    if now != words { words = now }
  }
  func fold(transcript isOpen: Bool) {
    Task {
      try? await desk.door.keepTranscriptOpen(isOpen)
      await readWords()
    }
  }
  func speak(_ language: Door.Language) {
    guard let cell else { return }
    Task {
      try? await desk.door.keepLanguage(cell.classId, language: language)
      await readWords()
    }
  }
  func makeTranscript() {
    guard let cell, let card = shown?.card, let words, let isFirst = shown?.isFirst else { return }
    let ask = TranscriptMaker.Ask(cell: cell, parts: card.parts, language: words.language, isFirst: isFirst)
    TranscriptMaker.shared.make(ask, desk.door) { [weak self] in
      self?.picked = .own
    }
  }
  var isMakingHere: Bool { TranscriptMaker.shared.now?.cell == cell }
}

extension Rules.ListeningBar {
  /// What the teacher chooses of it.
  var own: Rules.ListeningWays {
    Rules.ListeningWays(speed: speed, skipsSilence: skipsSilence, hasBoost: hasBoost)
  }
}
