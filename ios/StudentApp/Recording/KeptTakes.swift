import Foundation
import StudentAPI

/// Takes kept on the server as they are recorded (docs/plans/audio-submissions-plan.md, "A take is saved to the server
/// as it is recorded"; the web page's s/take-sync.ts). Each 10-second piece is written to the phone first and sent from
/// there, so a piece waits through no signal, a closed app or a dead battery. The phone keeps every piece until the
/// take ends (kept as a part, started over or thrown away), so it can always join what it has into one file; what
/// landed stays on the server 30 days, for another phone or computer signed in as the same student.
///
/// Only the student who recorded a take sends it or is shown it. A take the phone has not touched for a day is wiped
/// from it, as the web page wipes unsent pieces (docs/decisions/2026-12-01-unsent-pieces-kept-24-hours.md).
@MainActor
final class KeptTakes {
  /// One take as the phone keeps it, beside its pieces.
  struct Kept: Codable, Equatable {
    let id: String, enrollment: String, piece: String, mime: String, started: Date
    var touched: Date
    /// Each piece on the phone, by number, and its length in milliseconds.
    var ms: [Int: Int] = [:]
    var landed: Set<Int> = []
    /// Pieces whose length the server has been told.
    var told: Set<Int> = []
    var begun = false
    /// Why the server takes no more of it (the work closed, it was sent), or nil.
    var stopped: String?
    /// Thrown away or kept: deleted on the server, then here.
    var dropping = false

    /// The unbroken run from piece 0: what joins into one file.
    var run: [Int] { Array((0..<(ms.keys.max() ?? -1) + 1).prefix { ms[$0] != nil }) }
    var length: Int { run.reduce(0) { $0 + (ms[$1] ?? 0) } }
  }

  /// What a take that did not finish left, for Recording Stopped.
  struct Left: Equatable { let take: String, ms: Int }

  let folder: URL
  /// This phone's own random id, made once and kept on it; the server keeps only its SHA-256.
  let device: String
  private var server: (any StudentServer)?
  private var me: SignedIn?
  private var running: [String: Task<Void, Never>] = [:]
  private var again: Set<String> = []
  private var links: [String: (urls: [Int: URL], until: Date)] = [:]
  /// How long a take untouched stays on the phone.
  static let keptFor: TimeInterval = 24 * 3600

  init(folder: URL = KeptTakes.place, defaults: UserDefaults = .standard) {
    self.folder = folder
    if let made = defaults.string(forKey: "takeDevice") {
      device = made
    } else {
      device = UUID().uuidString.lowercased()
      defaults.set(device, forKey: "takeDevice")
    }
  }

  /// Not backed up; readable while the phone is locked, since a recording goes on then.
  nonisolated static var place: URL {
    let url = URL.applicationSupportDirectory.appending(path: "Takes", directoryHint: .isDirectory)
    try? FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
    var values = URLResourceValues()
    values.isExcludedFromBackup = true
    var marked = url
    try? marked.setResourceValues(values)
    return url
  }

  // MARK: Who is signed in

  /// A student is signed in: their takes left unsent are sent; any take untouched for a day leaves the phone.
  func use(_ server: any StudentServer, _ me: SignedIn) {
    signedOut()
    (self.server, self.me) = (server, me)
    for kept in all() {
      if Date().timeIntervalSince(kept.touched) > Self.keptFor {
        remove(kept.id)
      } else if kept.enrollment == me.enrollment {
        kick(kept.id)
      }
    }
  }

  /// Nothing more is sent; what is on the phone stays for the same student's next sign-in.
  func signedOut() {
    running.values.forEach { $0.cancel() }
    running = [:]
    (server, me) = (nil, nil)
  }

  // MARK: Recording

  /// A new take of `piece` for the student signed in; nil when no one is.
  func begin(_ piece: String, mime: String) -> String? {
    guard let me else { return nil }
    let id = UUID().uuidString.lowercased()
    save(Kept(id: id, enrollment: me.enrollment, piece: piece, mime: mime, started: Date(), touched: Date()))
    kick(id)
    return id
  }

  /// A piece, written to the phone, then sent.
  func add(_ piece: Segmenter.Piece, to take: String) {
    guard var kept = load(take) else { return }
    let file = folder.appending(path: take).appending(path: String(piece.seq))
    guard
      (try? piece.data.write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication]))
        != nil
    else { return }
    kept.ms[piece.seq] = piece.ms
    kept.touched = Date()
    save(kept)
    kick(take)
  }

  /// The pieces joined, from piece 0 to the first missing one, as one file; nil when there are none.
  func whole(_ take: String) -> URL? {
    guard let kept = load(take), !kept.run.isEmpty else { return nil }
    let out = URL.temporaryDirectory.appending(path: take + ".mp4")
    var data = Data()
    for seq in kept.run {
      guard let piece = try? Data(contentsOf: folder.appending(path: take).appending(path: String(seq))) else { break }
      data.append(piece)
    }
    return (try? data.write(to: out)) == nil ? nil : out
  }

  /// The take is a part now, or the student threw it away or started over: it goes, here and on the server.
  func done(_ take: String) {
    guard var kept = load(take) else { return }
    kept.dropping = true
    for seq in kept.ms.keys {
      try? FileManager.default.removeItem(at: folder.appending(path: take).appending(path: String(seq)))
    }
    kept.ms = [:]
    save(kept)
    kick(take)
  }

}

extension KeptTakes {
  // MARK: Found again

  /// The newest take of `piece` this student left unfinished, on the phone or else on the server, other than
  /// `skipping` (the one recording, the ones uploading). One on the server is copied to the phone first.
  func left(_ piece: String, skipping: Set<String>) async -> Left? {
    guard let me, let server else { return nil }
    let here = all().filter {
      $0.enrollment == me.enrollment && $0.piece == piece && !$0.dropping && !$0.run.isEmpty
        && !skipping.contains($0.id)
    }
    if let newest = here.max(by: { $0.started < $1.started }) { return Left(take: newest.id, ms: newest.length) }
    guard let there = try? await server.takeList(piece, device: device, me) else { return nil }
    for info in there where !info.elsewhere && info.landed > 0 {
      guard let id = info.take_id, !skipping.contains(id), load(id) == nil else { continue }
      if await fetch(info, piece: piece, server, me) {
        return Left(take: id, ms: info.ms)
      }
    }
    return nil
  }

  /// A take's pieces read back from the server onto the phone.
  private func fetch(_ info: TakeInfo, piece: String, _ server: any StudentServer, _ me: SignedIn) async -> Bool {
    guard let id = info.take_id else { return false }
    let ms = info.ms
    var kept = Kept(
      id: id, enrollment: me.enrollment, piece: piece, mime: info.mime ?? Take.mime, started: Date(), touched: Date(),
      begun: true)
    let place = folder.appending(path: id)
    try? FileManager.default.createDirectory(at: place, withIntermediateDirectories: true)
    var from = 0
    while true {
      guard let page = try? await server.takeRead(id, from: from, device: device, me) else { return false }
      for piece in page.pieces {
        guard let link = piece.url.flatMap(URL.init(string:)), let data = try? await server.file(link) else {
          return false
        }
        try? data.write(
          to: place.appending(path: String(piece.seq)), options: .completeFileProtectionUntilFirstUserAuthentication)
        kept.ms[piece.seq] = 10_000
        kept.landed.insert(piece.seq)
        kept.told.insert(piece.seq)
      }
      guard page.more, let last = page.pieces.last?.seq else { break }
      from = last + 1
    }
    // The server's total is the true length; each piece's is a guess until the file is measured.
    if let last = kept.run.last { kept.ms[last] = max(1, ms - 10_000 * (kept.run.count - 1)) }
    save(kept)
    return !kept.run.isEmpty
  }

}

extension KeptTakes {
  // MARK: Sending

  /// Sends what is waiting, once: a take already sending goes round again.
  func kick(_ take: String) {
    guard server != nil else { return }
    if running[take] != nil {
      again.insert(take)
      return
    }
    running[take] = Task { [weak self] in
      var wait = 2.0
      while let self, !Task.isCancelled {
        self.again.remove(take)
        let sent = await self.send(take)
        if sent, !self.again.contains(take) { break }
        if !sent {
          try? await Task.sleep(for: .seconds(wait))
          wait = min(60, wait * 2)
        }
      }
      self?.running[take] = nil
    }
  }

  /// Waits until nothing is left to send for `take`, for tests and for a take about to be kept.
  func settle(_ take: String) async { await running[take]?.value }

  /// One pass: true when everything is sent or nothing more can be; false to try again later.
  private func send(_ take: String) async -> Bool {
    guard let server, let me, var kept = load(take), kept.enrollment == me.enrollment else { return true }
    if kept.dropping {
      do throws(Refusal) {
        if kept.begun { try await server.takeDrop(take, me) }
      } catch {
        guard error.endsSession || error.code != "network" else { return false }
      }
      remove(take)
      return true
    }
    if kept.stopped != nil { return true }
    do throws(Refusal) {
      if !kept.begun { kept = try await begin(kept, server, me) }
      try await upload(&kept, server, me)
      return true
    } catch {
      if ["elsewhere", "network", "link_expired", "too_many"].contains(error.code) {
        if error.code == "link_expired" { links[take] = nil }
        return false
      }
      kept.stopped = error.code
      save(kept)
      return true
    }
  }

  /// The take begun on the server. An older one of the same piece is replaced: the student chose to record again.
  private func begin(_ kept: Kept, _ server: any StudentServer, _ me: SignedIn) async throws(Refusal) -> Kept {
    var begun = TakeBegun(id: kept.id, piece: kept.piece, mime: kept.mime, device: device)
    do {
      _ = try await server.takeStart(begun, me)
    } catch  where error.code == "take_exists" && error.take != nil {
      begun.replacing = error.take
      _ = try await server.takeStart(begun, me)
    }
    var now = load(kept.id) ?? kept
    now.begun = true
    save(now)
    return now
  }

  /// Each piece not yet landed, at a link the server gives, then the lengths it has not been told. A pass that
  /// lands nothing waits and tries again, so a server that gives no link is not asked over and over.
  private func upload(_ kept: inout Kept, _ server: any StudentServer, _ me: SignedIn) async throws(Refusal) {
    while true {
      kept = load(kept.id) ?? kept
      let waiting = kept.ms.keys.filter { !kept.landed.contains($0) }.sorted()
      let held = try await ask(&kept, waiting, server, me)
      var moved = false
      for seq in waiting where !kept.landed.contains(seq) {
        guard let url = held[seq],
          let data = try? Data(contentsOf: folder.appending(path: kept.id).appending(path: String(seq)))
        else { continue }
        try await server.putPiece(data, at: url)
        kept.landed.insert(seq)
        merge(kept)
        moved = true
      }
      if waiting.isEmpty || kept.ms.keys.allSatisfy(kept.landed.contains) && !moved { return }
      if !moved { throw Refusal() }
    }
  }

  /// Links for the pieces waiting, kept 14 minutes; asked again when one is missing or there are lengths to tell.
  private func ask(_ kept: inout Kept, _ waiting: [Int], _ server: any StudentServer, _ me: SignedIn)
    async throws(Refusal) -> [Int: URL]
  {
    let untold = kept.ms.keys.filter { kept.landed.contains($0) && !kept.told.contains($0) }.sorted().prefix(120)
    var held = links[kept.id].flatMap { $0.until > Date() ? $0.urls : nil } ?? [:]
    guard let first = waiting.first ?? untold.first,
      waiting.contains(where: { held[$0] == nil }) || !untold.isEmpty
    else { return held }
    let report = untold.map { [$0, kept.ms[$0] ?? 10_000] }
    let count = waiting.isEmpty ? 0 : min(60, (waiting.last ?? first) - first + 1)
    let reply = try await server.takeLinks(
      TakeAsk(take: kept.id, from: first, count: count, ms: report, device: device), me)
    for pair in reply.landed where pair.count == 2 { kept.landed.insert(pair[0]) }
    kept.told.formUnion(report.map { $0[0] })
    for link in reply.links { held[link.seq] = URL(string: link.url) }
    links[kept.id] = (held, Date().addingTimeInterval(14 * 60))
    merge(kept)
    return held
  }

  /// What was sent, written over what is on the phone now, which may have new pieces.
  private func merge(_ sent: Kept) {
    guard var now = load(sent.id) else { return }
    now.landed.formUnion(sent.landed)
    now.told.formUnion(sent.told)
    save(now)
  }

}

extension KeptTakes {
  // MARK: On the phone

  func load(_ take: String) -> Kept? {
    guard let data = try? Data(contentsOf: folder.appending(path: take).appending(path: "take.json")) else {
      return nil
    }
    return try? JSONDecoder().decode(Kept.self, from: data)
  }

  private func save(_ kept: Kept) {
    let place = folder.appending(path: kept.id)
    try? FileManager.default.createDirectory(at: place, withIntermediateDirectories: true)
    try? JSONEncoder().encode(kept).write(
      to: place.appending(path: "take.json"), options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
  }

  private func remove(_ take: String) {
    try? FileManager.default.removeItem(at: folder.appending(path: take))
    links[take] = nil
  }

  func all() -> [Kept] {
    let names = (try? FileManager.default.contentsOfDirectory(atPath: folder.path)) ?? []
    return names.compactMap(load)
  }
}
