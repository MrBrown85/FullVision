import Foundation
import StudentAPI

/// Demo Mode's recordings, kept on the device and never sent, by the rules the server keeps (student_submit.rec_*):
/// the web's #demo-card-rec piece, The Conscription Crisis, takes a recording or a link, about 8 minutes in all.
extension DemoServer {
  static let recordingTitle = "The Conscription Crisis"
  private static let demoUpload = "demo-upload"

  private func recordingPiece(_ me: SignedIn) throws(Refusal) -> String? {
    let mine = try samples().first { $0.student.enrollment_id == me.enrollment }
    return mine?.assessments.first { $0.title == Self.recordingTitle }?.id
  }

  private var settings: RecSettings {
    RecSettings(
      takes_recording: true, takes_link: true, minutes: 8, per: "all", open: true, closes_on: nil, late_now: false,
      self_groups: false, self_group_max: nil)
  }

  private func held(_ piece: String) -> RecReply {
    if let made = recordings[piece] { return made }
    if let preset = try? DemoClass.recording(recordingSample) { return preset.rec }
    return RecReply(
      ok: true, assessment_id: piece, me: nil, status: "none", can_unsend: false, target_ms: 480_000,
      target_per: "all", parts: [], members: [], link: nil, revise: nil, transcript: nil, settings: settings)
  }

  func recList(_ me: SignedIn) throws(Refusal) -> RecListReply {
    guard let piece = try recordingPiece(me) else { return RecListReply(ok: true, recordings: []) }
    let rec = held(piece)
    let ms = rec.parts.reduce(0) { $0 + ($1.ms ?? 0) }
    let summary = RecSummary(
      status: rec.status, parts: rec.parts.count, ms: ms, last_at: rec.parts.last?.at, new_from_partner: 0)
    return RecListReply(ok: true, recordings: [RecListRow(assessment_id: piece, settings: settings, summary: summary)])
  }

  func rec(_ piece: String, _ me: SignedIn) throws(Refusal) -> RecReply {
    guard try recordingPiece(me) == piece else { throw Refusal(code: "not_found") }
    return held(piece)
  }

  private func change(_ piece: String, _ edit: (inout RecReply) throws(Refusal) -> Void) throws(Refusal) -> RecReply {
    var rec = held(piece)
    try edit(&rec)
    if rec.status == "none", !rec.parts.isEmpty { rec.status = "draft" }
    if rec.status == "draft", rec.parts.isEmpty { rec.status = "none" }
    recordings[piece] = rec
    return rec
  }

  private func openOnly(_ rec: RecReply) throws(Refusal) {
    if rec.status == "sent" || rec.status == "returned" { throw Refusal(code: "already_sent") }
  }

  func recPartStart(_ piece: String, _ part: NewPart, _ me: SignedIn) throws(Refusal) -> RecPartStartReply {
    guard try recordingPiece(me) == piece else { throw Refusal(code: "not_found") }
    if let again = held(piece).parts.first(where: { $0.id == part.request }) {
      return RecPartStartReply(ok: true, replayed: true, part_id: again.id, part: again, upload_url: Self.demoUpload)
    }
    let made = RecPart(
      id: part.request, name: part.name, by: me.enrollment, speakers: [me.enrollment], ms: part.ms,
      keep: [[0, part.ms]], peaks: part.peaks, mime: part.mime, at: Date().formatted(.iso8601), state: .uploading,
      bytes: part.bytes)
    _ = try change(piece) { (rec: inout RecReply) throws(Refusal) in
      try openOnly(rec)
      rec.parts.append(made)
    }
    return RecPartStartReply(
      ok: true, replayed: false, part_id: made.id, part: made, upload_url: Self.demoUpload + "/" + made.id)
  }

  /// The file is copied, as storage keeps its own: the app drops its copy once the part is up.
  func putAudio(_ file: URL, mime: String, at url: URL) throws(Refusal) {
    let kept = FileManager.default.temporaryDirectory.appending(path: "demo-" + url.lastPathComponent + ".m4a")
    try? FileManager.default.removeItem(at: kept)
    do { try FileManager.default.copyItem(at: file, to: kept) } catch { throw Refusal() }
    audio[url.lastPathComponent] = kept
  }

  private func partChange(_ id: String, _ edit: (inout RecPart) -> Void) throws(Refusal) -> RecPart {
    guard let piece = pieceOf(id) else { throw Refusal(code: "gone") }
    var out: RecPart?
    _ = try change(piece) { (rec: inout RecReply) throws(Refusal) in
      try openOnly(rec)
      guard let at = rec.parts.firstIndex(where: { $0.id == id }) else { throw Refusal(code: "gone") }
      edit(&rec.parts[at])
      out = rec.parts[at]
    }
    guard let out else { throw Refusal(code: "gone") }
    return out
  }

  func recPartFinish(_ part: String, _ me: SignedIn) throws(Refusal) -> RecPart {
    guard audio[part] != nil else { throw Refusal(code: "missing") }
    return try partChange(part) { $0.state = .ready }
  }

  func recPartUpdate(_ part: String, _ patch: RecPatch, _ me: SignedIn) throws(Refusal) -> RecPart {
    try partChange(part) { found in
      if let name = patch.name { found.name = name.isEmpty ? nil : name }
      if let keep = patch.keep { found.keep = keep.map { $0.map(Optional.some) } }
      if let speakers = patch.speakers { found.speakers = speakers }
    }
  }

  func recPartDelete(_ part: String, _ me: SignedIn) throws(Refusal) {
    guard let piece = pieceOf(part) else { return }
    _ = try change(piece) { (rec: inout RecReply) throws(Refusal) in
      try openOnly(rec)
      rec.parts.removeAll { $0.id == part }
    }
    audio[part] = nil
  }

  func recLinks(_ piece: String, _ me: SignedIn) -> [String: URL] {
    // The sample's own parts play the web page's two sample sounds, turn about (assets/sample-audio).
    held(piece).parts.enumerated().reduce(into: [:]) { links, item in
      let sample = Bundle.main.url(forResource: "sample-part-\(item.offset % 2 + 1)", withExtension: "m4a")
      links[item.element.id] = audio[item.element.id] ?? sample
    }
  }

  func recSend(_ piece: String, request: String, transcript: RecTranscriptSent?, _ me: SignedIn) throws(Refusal) {
    _ = try change(piece) { (rec: inout RecReply) throws(Refusal) in
      try openOnly(rec)
      if rec.parts.isEmpty { throw Refusal(code: "no_parts") }
      if rec.parts.contains(where: { $0.state == .uploading }) { throw Refusal(code: "uploading") }
      (rec.status, rec.sent_at, rec.sent_by, rec.can_unsend) = ("sent", Date().formatted(.iso8601), me.enrollment, true)
      // Sent again after a revision: what to fix is done with.
      rec.revise = nil
      if let transcript {
        rec.transcript = RecTranscript(by: "students", lang: transcript.lang, lines: transcript.lines)
      }
    }
  }

  func recPartMove(_ part: String, before: String?, _ me: SignedIn) throws(Refusal) -> [String] {
    guard let piece = pieceOf(part) else { throw Refusal(code: "gone") }
    let rec = try change(piece) { (rec: inout RecReply) throws(Refusal) in
      try openOnly(rec)
      guard let from = rec.parts.firstIndex(where: { $0.id == part }) else { throw Refusal(code: "gone") }
      let moving = rec.parts.remove(at: from)
      rec.parts.insert(moving, at: before.flatMap { b in rec.parts.firstIndex { $0.id == b } } ?? rec.parts.count)
    }
    return rec.parts.map(\.id)
  }

  /// Split at `at` ms into the file: the first half keeps its id and name, the second is new and unnamed. Both play the
  /// one file, each keeping its own side of the moment.
  func recPartSplit(_ part: String, at: Int, request: String, _ me: SignedIn) throws(Refusal) -> RecSplitReply {
    guard let piece = pieceOf(part) else { throw Refusal(code: "gone") }
    var halves: (RecPart, RecPart)?
    let rec = try change(piece) { (rec: inout RecReply) throws(Refusal) in
      try openOnly(rec)
      guard let index = rec.parts.firstIndex(where: { $0.id == part }) else { throw Refusal(code: "gone") }
      var first = rec.parts[index]
      let (from, to) = Recording.span(first)
      guard at - from >= 500, to - at >= 500 else { throw Refusal(code: "bad_split") }
      var second = first
      (second.id, second.name, second.at) = (request, nil, Date().formatted(.iso8601))
      first.keep = [[from, at]]
      second.keep = [[at, to]]
      rec.parts[index] = first
      rec.parts.insert(second, at: index + 1)
      audio[request] = audio[part]
      halves = (first, second)
    }
    guard let halves else { throw Refusal(code: "gone") }
    return RecSplitReply(ok: true, replayed: false, part: halves.0, second: halves.1, order: rec.parts.map(\.id))
  }

  func recFeedback(_ piece: String, _ me: SignedIn) throws(Refusal) -> RecFeedbackReply {
    let status = held(piece).status
    guard status == "returned" || status == "revise", let preset = try? DemoClass.recording(recordingSample) else {
      return RecFeedbackReply(ok: true, returned: false, comments: [], criteria: [])
    }
    return preset.feedback
  }

  private func pieceOf(_ part: String) -> String? {
    if let found = recordings.first(where: { $0.value.parts.contains { $0.id == part } })?.key { return found }
    let preset = try? DemoClass.recording(recordingSample)
    return preset?.rec.parts.contains { $0.id == part } == true ? preset?.rec.assessment_id : nil
  }

  func recUnsend(_ piece: String, _ me: SignedIn) throws(Refusal) {
    _ = try change(piece) { (rec: inout RecReply) throws(Refusal) in
      (rec.status, rec.sent_at, rec.sent_by, rec.can_unsend, rec.link) = ("draft", nil, nil, false, nil)
    }
  }

  func recLink(_ piece: String, url: String, request: String, _ me: SignedIn) throws(Refusal) {
    _ = try change(piece) { (rec: inout RecReply) throws(Refusal) in
      try openOnly(rec)
      let at = Date().formatted(.iso8601)
      (rec.status, rec.sent_at, rec.sent_by, rec.can_unsend) = ("sent", at, me.enrollment, true)
      rec.link = RecSentLink(url: url, at: at)
    }
  }
}
