import FullVisionKit
import Foundation
import Observation
import StudentAPI

/// One piece's recording, Your Recording on the web page (s/rec.ts): parts recorded here or by a partner, each renamed,
/// trimmed or thrown away, then sent; or a link pasted instead. Each change goes to the server at once. A part waits on
/// the device until its file is up and the server has checked it.
@MainActor @Observable
final class Recording {
  /// A part on its way up, or one that did not make it.
  struct Upload: Identifiable, Equatable {
    let id: String
    let take: Take
    var failed = false
    /// Record Again: the part this take takes the place of.
    var replacing: String?
  }

  let piece: String, title: String
  var rec: RecReply?
  private(set) var uploads: [Upload] = []
  private(set) var busy = false
  /// The last thing that did not work, in a plain sentence.
  var message = ""
  let player = PartPlayer()
  /// A take that did not finish, found again: Recording Stopped shows until the student says what to do with it.
  var left: KeptTakes.Left?
  /// The transcript written out on this phone, kept for this visit only, and whether it goes with the recording.
  var transcript: TranscriptDraft?
  let session: Session
  /// Its page is on screen, where a part is recorded, named or cut.
  @ObservationIgnored var isShown = false

  init(piece: String, title: String, session: Session) {
    (self.piece, self.title, self.session) = (piece, title, session)
  }

  var parts: [RecPart] { rec?.parts ?? [] }
  var status: String { rec?.status ?? "none" }
  var isSent: Bool { ["sent", "returned"].contains(status) }
  var isOpen: Bool { rec?.settings.open ?? false }
  var canChange: Bool { isOpen && !isSent }
  var isRevising: Bool { status == "revise" }
  var takesRecording: Bool { rec?.settings.takes_recording ?? false }
  var takesLink: Bool { rec?.settings.takes_link ?? false }
  var totalMs: Int { parts.reduce(0) { $0 + Self.keptMs($1) } }

  /// How long a part plays: what is kept of it.
  nonisolated static func keptMs(_ part: RecPart) -> Int {
    let kept = part.keep.reduce(0) { $0 + (($1.last ?? 0) ?? 0) - (($1.first ?? 0) ?? 0) }
    return kept > 0 ? kept : part.ms ?? 0
  }
  /// The first and last millisecond kept.
  nonisolated static func span(_ part: RecPart) -> (Int, Int) {
    let from = (part.keep.first?.first ?? 0) ?? 0
    let to = (part.keep.last?.last ?? nil) ?? part.ms ?? 0
    return (from, max(from, to))
  }
  /// "Part 2" for a part with no name.
  func name(_ part: RecPart) -> String {
    part.name ?? "Part \((parts.firstIndex { $0.id == part.id } ?? parts.count) + 1)"
  }
  func mine(_ part: RecPart) -> Bool { part.by == nil || part.by == rec?.me || rec?.me == nil }

  /// "4:05"
  nonisolated static func clock(_ ms: Int) -> String {
    let all = max(0, ms) / 1000
    return all >= 3600
      ? String(format: "%d:%02d:%02d", all / 3600, all / 60 % 60, all % 60)
      : String(format: "%d:%02d", all / 60, all % 60)
  }

  func read() async {
    await go { server, me throws(Refusal) in self.rec = try await server.rec(self.piece, me) }
  }

  /// A take from the microphone: started, its file put where the server says, then checked.
  func add(_ take: Take, replacing: String? = nil) async {
    let upload = Upload(id: UUID().uuidString.lowercased(), take: take, replacing: replacing)
    uploads.append(upload)
    await up(upload)
  }

  func tryAgain(_ upload: Upload) async {
    guard let at = uploads.firstIndex(of: upload) else { return }
    uploads[at].failed = false
    await up(uploads[at])
  }

  func throwAway(_ upload: Upload) {
    uploads.removeAll { $0.id == upload.id }
    try? FileManager.default.removeItem(at: upload.take.file)
    if let kept = upload.take.kept { session.takes.done(kept) }
  }

  private func up(_ upload: Upload) async {
    let take = upload.take
    let part = NewPart(
      name: nil, ms: take.ms, peaks: take.peaks, mime: Take.mime, bytes: take.bytes, request: upload.id)
    let done = await go { server, me throws(Refusal) in
      let started = try await server.recPartStart(self.piece, part, me)
      if started.part.state != .ready {
        guard let url = URL(string: started.upload_url) else { throw Refusal() }
        try await server.putAudio(take.file, mime: Take.mime, at: url)
        _ = try await server.recPartFinish(started.part_id, me)
      }
      // Record Again: the new take goes where the old part was, and the old one goes.
      if let old = upload.replacing {
        _ = try await server.recPartMove(started.part_id, before: old, me)
        try await server.recPartDelete(old, me)
      }
      self.rec = try await server.rec(self.piece, me)
    }
    if done {
      uploads.removeAll { $0.id == upload.id }
      try? FileManager.default.removeItem(at: take.file)
      // The part is safe: the copy kept as it was recorded goes.
      if let kept = take.kept { session.takes.done(kept) }
      await after()
    } else if let at = uploads.firstIndex(where: { $0.id == upload.id }) {
      uploads[at].failed = true
    }
  }

  func rename(_ part: RecPart, _ name: String) async {
    let named = String(name.trimmingCharacters(in: .whitespacesAndNewlines).prefix(30))
    await change(part, RecPatch(name: named.isEmpty ? nil : named))
  }

  /// Keeps from `from` to `to`, in milliseconds into the part.
  func trim(_ part: RecPart, from: Int, to: Int) async {
    await change(part, RecPatch(keep: [[from, to]]))
  }

  private func change(_ part: RecPart, _ patch: RecPatch) async {
    await go { server, me throws(Refusal) in
      let got = try await server.recPartUpdate(part.id, patch, me)
      self.swap(got)
    }
  }

  private func swap(_ part: RecPart) {
    guard let at = rec?.parts.firstIndex(where: { $0.id == part.id }) else { return }
    rec?.parts[at] = part
  }

  func remove(_ part: RecPart) async {
    if player.playing == part.id { player.stop() }
    await go { server, me throws(Refusal) in
      try await server.recPartDelete(part.id, me)
      self.rec?.parts.removeAll { $0.id == part.id }
    }
  }

  func play(_ part: RecPart) async {
    if player.playing == part.id { return player.stop() }
    await go { server, me throws(Refusal) in
      guard let url = try await server.recLinks(self.piece, me)[part.id] else { throw Refusal(code: "not_found") }
      self.player.play(part.id, url, spans: Self.spans(part))
    }
  }

  /// Play All: every part in order, each only what of it is kept.
  func playAll() {
    if player.playing == "all" { return player.stop() }
    guard let me = session.signedIn else { return }
    let (server, piece) = (session.server, piece)
    player.playAll(parts.map { ($0.id, Self.spans($0)) }) { id in
      (try? await server.recLinks(piece, me))?[id]
    }
  }

  /// Each stretch kept, in milliseconds; the whole part when nothing was cut.
  nonisolated static func spans(_ part: RecPart) -> [(Int, Int)] {
    let kept = part.keep.compactMap { range -> (Int, Int)? in
      guard let from = range.first ?? nil, let to = range.last ?? nil, to > from else { return nil }
      return (from, to)
    }
    return kept.isEmpty ? [(0, part.ms ?? 0)] : kept
  }

  /// Cut Selection: the stretch from `from` to `to` is taken out of what is kept.
  func cut(_ part: RecPart, from: Int, to: Int) async {
    var keep: [[Int]] = []
    for (start, end) in Self.spans(part) {
      if from > start { keep.append([start, min(end, from)]) }
      if to < end { keep.append([max(start, to), end]) }
    }
    keep = keep.filter { $0[1] - $0[0] >= 100 }
    guard !keep.isEmpty else { return }
    await change(part, RecPatch(keep: keep))
  }

  /// Hand In Recording, or Send Again after a revision; with the transcript when the student chose to send it.
  func send(transcript: RecTranscriptSent? = nil) async {
    let request = UUID().uuidString.lowercased()
    player.stop()
    await sent { server, me throws(Refusal) in
      try await server.recSend(self.piece, request: request, transcript: transcript, me)
    }
  }

  func unsend() async {
    await sent { server, me throws(Refusal) in try await server.recUnsend(self.piece, me) }
  }

  /// A link pasted instead: checked here first, as the web page checks it (s/rec-link-check.ts).
  @discardableResult
  func sendLink(_ text: String) async -> Bool {
    let checked = Self.check(text)
    guard case .success(let url) = checked else {
      if case .failure(let why) = checked { message = why.words }
      return false
    }
    let request = UUID().uuidString.lowercased()
    return await sent { server, me throws(Refusal) in
      try await server.recLink(self.piece, url: url, request: request, me)
    }
  }

  @discardableResult
  private func sent(_ ask: @escaping (any StudentServer, SignedIn) async throws(Refusal) -> Void) async -> Bool {
    let done = await go { server, me throws(Refusal) in
      try await ask(server, me)
      self.rec = try await server.rec(self.piece, me)
    }
    if done { await after() }
    return done
  }

  /// The card and the class's list show what changed.
  func after() async {
    await session.recordings?.read()
    await session.askWhatIsIn()
  }

  @discardableResult
  func go(_ ask: (any StudentServer, SignedIn) async throws(Refusal) -> Void) async -> Bool {
    guard let me = session.signedIn else { return false }
    busy = true
    message = ""
    defer { busy = false }
    do throws(Refusal) {
      try await ask(session.server, me)
      return true
    } catch {
      if ["signed_out", "card_stopped", "card_expired"].contains(error.code) {
        session.end(error)
      } else {
        message = Self.words(error)
        // Sent or changed from somewhere else meanwhile: what is there now is shown.
        if ["already_sent", "cannot_change", "grading_started", "gone"].contains(error.code) {
          rec = try? await session.server.rec(piece, me)
        }
      }
      return false
    }
  }
}
