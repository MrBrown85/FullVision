import Foundation
import FullVisionKit
import Observation
import TeacherKit

/// One open Add Work sheet: one assessment, its class, and the pages read so far. What waits for whom is kept by the
/// data layer (scripts/teacher-pack/add-work.mjs); the pictures are here, by the key each page goes by there.
@MainActor @Observable
final class AddWork {
  private let teacher: Teacher
  private let assessment: String
  private(set) var sheet: Waiting?
  private(set) var pages: [String: WorkPage] = [:]
  /// Pages being read: "Reading Page 3 of 56…".
  private(set) var reading: String?
  /// Work being added: "Adding 3 of 28…".
  private(set) var adding: String?
  var refused: String?
  /// Pages being turned.
  private(set) var turning: Set<Int> = []
  /// Files shared into FullVision, until the teacher says whose they are.
  private(set) var shared: [Data]

  init(teacher: Teacher, assessment: String, shared: [Data] = []) {
    (self.teacher, self.assessment, self.shared) = (teacher, assessment, shared)
  }

  var engine: Engine { teacher.engine }
  var isWaiting: Bool {
    reading != nil || adding != nil || (sheet?.waiting ?? 0) > 0 || hasScan || !shared.isEmpty
  }
  var hasScan: Bool { sheet?.scan.map { !$0.pieces.isEmpty } ?? false }

  func open() async {
    guard let course = teacher.classID, sheet == nil else { return }
    await ask(
      "open(\(Teacher.quote(teacher.current(course))), \(Teacher.quote(teacher.current(assessment))), \(shared.count))")
  }

  /// Read again: something changed on this phone or another device.
  func look() async { if sheet != nil { await ask("view()") } }

  func close() {
    let engine = engine
    Task { _ = try? await engine.call("FullVisionTeacher.addWork.close()") }
  }

  private func ask(_ call: String) async {
    if let now = try? await engine.value(Waiting.self, "FullVisionTeacher.addWork." + call) { show(now) }
  }

  /// Two changes at once (a name tapped while the next page is read) can answer out of order. An older answer shown
  /// over a newer one would lose the name offered there: the reading is over by then and does not ask again.
  func show(_ now: Waiting) { if now.no > sheet?.no ?? 0 { sheet = now } }

  // MARK: Pages

  /// The files read into pages, in order. nil when one can't be used: `refused` says why, and none of them wait.
  private func read(_ files: [Data], scan: Bool, straightening: Bool) async -> [PageReading.Page]? {
    refused = nil
    reading = scan ? "Opening the Scan…" : "Reading…"
    defer { reading = nil }
    let got = await PageReading.read(files, scan: scan, straightening: straightening) { [weak self] page, count in
      self?.reading = "Reading Page \(page) of \(count)…"
    }
    refused = got.refused
    guard got.refused == nil, !got.pages.isEmpty else { return nil }
    for page in got.pages { pages[page.key] = page.page }
    return got.pages
  }

  func add(_ files: [Data], to student: String, straightening: Bool) async {
    guard let read = await read(files, scan: false, straightening: straightening) else { return }
    let from = read[0].page.from == "pdf" ? "PDF" : "Photos"
    await ask("place(\(Teacher.quote(student)), '\(from)', \(read.js(engine)))")
  }

  func addShared(to student: String) async {
    await add(shared, to: student, straightening: true)
    if refused == nil { shared = [] }
  }

  func split(_ files: [Data], straightening: Bool) async {
    guard let read = await read(files, scan: true, straightening: straightening) else { return }
    await ask("scan(\(read.js(engine)))")
    shared = []
  }

  // MARK: The scan

  /// One change to the cuts or the names, by the split model's own name for it.
  func cut(_ how: String, _ given: String...) async {
    await ask("cut(" + (["'\(how)'"] + given).joined(separator: ", ") + ")")
  }

  func name(_ piece: Waiting.Cut, _ student: String) async { await cut("name", "\(piece.at)", Teacher.quote(student)) }

  func fits(_ piece: Waiting.Cut, _ text: String) async -> [Waiting.Fit] {
    let call = "FullVisionTeacher.addWork.fits(\(piece.at), \(Teacher.quote(text)))"
    return (try? await engine.value([Waiting.Fit].self, call)) ?? []
  }

  func turn(_ tile: Waiting.Tile) async {
    guard let was = pages[tile.key], turning.insert(tile.no).inserted else { return }
    defer { turning.remove(tile.no) }
    guard let page = await PageReading.turned(was) else {
      refused = "That page couldn’t be turned. Try again."
      return
    }
    pages[page.key] = page.page
    await ask("turned(\(tile.no), \(page.js(engine)))")
  }

  /// Reads the name at the top of each piece with none, one after another, so it can be offered. A page with no words
  /// is called read after three tries, and never when the reading was stopped. A page Vision failed to read is never
  /// called read: after three failures it waits for the next reading (the pieces change, or the app comes back).
  func readNames(_ read: (WorkPage, [String]) async -> [String]? = PageReading.topLines) async {
    var empty: [String: Int] = [:], failed: [String: Int] = [:]
    let names = (sheet?.rows ?? []).flatMap { $0.name.split(separator: " ").map(String.init) }
    while !Task.isCancelled,
      let piece = sheet?.scan?.pieces.first(where: { !$0.read && $0.sid.isEmpty && failed[$0.key, default: 0] < 3 }),
      let page = pages[piece.key]
    {
      guard let lines = await read(page, names) else {
        failed[piece.key, default: 0] += 1
        try? await Task.sleep(for: .milliseconds(300))
        continue
      }
      empty[piece.key, default: 0] += lines.isEmpty ? 1 : 0
      if lines.isEmpty, Task.isCancelled || empty[piece.key, default: 0] < 3 {
        try? await Task.sleep(for: .milliseconds(300))
        continue
      }
      await ask("lines(\(Teacher.quote(piece.key)), [\(lines.map(Teacher.quote).joined(separator: ","))])")
    }
  }

  // MARK: The students

  func check() async { await ask("check()") }
  func choose(_ student: String, _ choice: String) async { await ask("choose(\(Teacher.quote(student)), '\(choice)')") }
  func onPaper(_ student: String, _ on: Bool) async { await ask("paper(\(Teacher.quote(student)), \(on))") }
  func takeOff(_ student: String, _ piece: String) async {
    await ask("takeOff(\(Teacher.quote(student)), \(Teacher.quote(piece)))")
  }
  func move(_ piece: String, from: String, to: String) async {
    await ask("move(\(Teacher.quote(from)), \(Teacher.quote(to)), \(Teacher.quote(piece)))")
  }

  /// Add Work for N Students.
  func add() async {
    adding = "Adding…"
    let engine = engine
    let watching = Task {
      while !Task.isCancelled {
        let now = try? await engine.value(String.self, "FullVisionTeacher.addWork.progress()")
        if let now, !now.isEmpty, !Task.isCancelled { adding = now }
        try? await Task.sleep(for: .milliseconds(300))
      }
    }
    await ask("run()")
    watching.cancel()
    adding = nil
    teacher.changed()
  }

  /// Leave Not In, for a student still not in after the others were added.
  func leave(_ student: String) async { await ask("leave(\(Teacher.quote(student)))") }

  /// On Paper, for a student still not in after the others were added.
  func markOnPaper(_ student: String) async {
    await ask("paperNow(\(Teacher.quote(student)))")
    teacher.changed()
  }
}
