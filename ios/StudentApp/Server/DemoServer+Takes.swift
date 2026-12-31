import Foundation
import StudentAPI

/// One of Demo Mode's takes: what the server keeps of it (2026120108_recording_takes.sql, git tag before-lean).
struct DemoTake: Sendable {
  let id: String, piece: String, enrollment: String, mime: String, started: Date
  var last: Date
  var ms: [Int: Int] = [:]
  var landed: [Int: Int] = [:]
  var device: String
}

/// Demo Mode's takes, kept in memory by the server's rules: one per student per piece, a newer one replacing an older
/// only when it names it, and a piece never put twice.
extension DemoServer {
  private func info(_ take: DemoTake, for device: String) -> TakeInfo {
    let stamp = ISO8601DateFormatter()
    return TakeInfo(
      take_id: take.id, assessment_id: take.piece, mime: take.mime, started_at: stamp.string(from: take.started),
      last_at: stamp.string(from: take.last), pieces: (take.landed.keys.max() ?? -1) + 1,
      ms: take.landed.keys.reduce(0) { $0 + (take.ms[$1] ?? 10_000) }, landed: take.landed.count,
      bytes: take.landed.values.reduce(0, +),
      elsewhere: take.device != device && Date().timeIntervalSince(take.last) < 60)
  }

  private func link(_ take: String, _ seq: Int) -> URL { URL(string: "demo-take:\(take)/\(seq)")! }

  func takeStart(_ take: TakeBegun, _ me: SignedIn) throws(Refusal) -> TakeInfo {
    if let had = takes[take.id] { return info(had, for: take.device) }
    if let older = takes.values.first(where: { $0.piece == take.piece && $0.enrollment == me.enrollment }) {
      if older.device != take.device, Date().timeIntervalSince(older.last) < 60 { throw Refusal(code: "elsewhere") }
      guard take.replacing == older.id else { throw Refusal(code: "take_exists", take: older.id) }
      try takeDrop(older.id, me)
    }
    let made = DemoTake(
      id: take.id, piece: take.piece, enrollment: me.enrollment, mime: take.mime, started: Date(), last: Date(),
      device: take.device)
    takes[take.id] = made
    return info(made, for: take.device)
  }

  func takeLinks(_ asking: TakeAsk, _ me: SignedIn) throws(Refusal) -> TakeLinksReply {
    let (take, device) = (asking.take, asking.device)
    guard var held = takes[take], held.enrollment == me.enrollment else { throw Refusal(code: "gone") }
    for pair in asking.ms where pair.count == 2 { held.ms[pair[0]] = pair[1] }
    held.device = device
    takes[take] = held
    let asked = Array(asking.from..<min(1100, asking.from + asking.count))
    return TakeLinksReply(
      ok: true, take: info(held, for: device),
      links: asked.map { .init(seq: $0, url: link(take, $0).absoluteString) },
      landed: asked.compactMap { seq in held.landed[seq].map { [seq, $0] } },
      expires_at: ISO8601DateFormatter().string(from: Date().addingTimeInterval(900)))
  }

  func putPiece(_ data: Data, at url: URL) throws(Refusal) {
    let parts = url.absoluteString.replacing("demo-take:", with: "").split(separator: "/").map(String.init)
    guard parts.count == 2, let seq = Int(parts[1]), var held = takes[parts[0]] else { throw Refusal(code: "gone") }
    guard held.landed[seq] == nil else { return }
    held.landed[seq] = data.count
    held.last = Date()
    takes[held.id] = held
    takePieces[url] = data
  }

  func takeList(_ piece: String, device: String, _ me: SignedIn) -> [TakeInfo] {
    takes.values.filter { $0.piece == piece && $0.enrollment == me.enrollment }.map { info($0, for: device) }
  }

  func takeRead(_ take: String, from: Int, device: String, _ me: SignedIn) throws(Refusal) -> TakeReadReply {
    guard let held = takes[take], held.enrollment == me.enrollment else { throw Refusal(code: "gone") }
    let seqs = held.landed.keys.sorted().filter { $0 >= from }
    return TakeReadReply(
      ok: true, take: info(held, for: device),
      pieces: seqs.prefix(200).map { .init(seq: $0, bytes: held.landed[$0] ?? 0, url: link(take, $0).absoluteString) },
      more: seqs.count > 200)
  }

  func takeDrop(_ take: String, _ me: SignedIn) throws(Refusal) {
    guard let held = takes[take], held.enrollment == me.enrollment else { return }
    for seq in held.landed.keys { takePieces[link(take, seq)] = nil }
    takes[take] = nil
  }
}
