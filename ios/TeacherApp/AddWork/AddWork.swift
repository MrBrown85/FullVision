import FullVisionKit
import Observation
import TeacherKit
import UIKit

/// One open Add Work sheet: one assessment and its class. The pages, whose they are and how a scan is cut are kept in the
/// engine by the Mac's own rules (features/add-work/mac). This gives them files, makes the pictures they ask for, says
/// what was pressed, and shows what they answer.
@MainActor @Observable
final class AddWork {
  private let teacher: Teacher
  private let assessment: String
  private(set) var sheet: Rules.PhoneAddWork?
  /// Pages being read: "Reading Page 3 of 56…".
  private(set) var reading: String?
  private(set) var isAdding = false
  var refused: String?
  /// Files shared into FullVision, until the teacher says whose they are.
  private(set) var shared: [Data]
  let talking: Talking

  private struct Given {
    let files: [Data]
    let straightening: Bool
  }
  /// The files given, by the names the rules know them by.
  @ObservationIgnored private var given: [String: Given] = [:]
  /// Who waits for them to be read.
  @ObservationIgnored private var waits: [String: CheckedContinuation<Void, Never>] = [:]
  @ObservationIgnored private var isRead: Set<String> = []
  @ObservationIgnored private var count = 0
  @ObservationIgnored private var asked = 0
  @ObservationIgnored private var shown = 0
  @ObservationIgnored private var working: Task<Void, Never>?
  @ObservationIgnored private let small = NSCache<NSString, UIImage>()

  init(teacher: Teacher, assessment: String, shared: [Data] = []) {
    (self.teacher, self.assessment, self.shared) = (teacher, assessment, shared)
    talking = Talking(teacher)
  }

  private var rules: Rules { teacher.door.rules }
  private var split: Rules.SplitShown? { sheet?.shown.scan?.split }
  var pieces: [Rules.PieceShown] { split?.page.pieces ?? [] }
  var hasScan: Bool { !pieces.isEmpty }
  var isTurning: Bool { split?.isTurning == true }
  /// "Adding 3 of 28…", while work is being added.
  var adding: String? { isAdding ? sheet?.shown.page.button.words : nil }
  var isWaiting: Bool { reading != nil || isAdding || !loses.isEmpty }
  /// What leaving lets go: "3 pieces are waiting."
  var loses: String {
    guard !shared.isEmpty else { return sheet?.loses ?? "" }
    return shared.count == 1 ? "1 file is waiting." : "\(shared.count) files are waiting."
  }

  func open() async {
    guard let course = teacher.classID, sheet == nil else { return }
    let place = (
      Door.ClassId(rawValue: teacher.current(course)), Door.AssessmentId(rawValue: teacher.current(assessment))
    )
    await act { try await $0.addWorkOpened(place.0, assessmentId: place.1) }
    working = Task { [weak self] in await self?.makeWhatIsAsked() }
    await lookForAdded()
  }

  /// What is in already, asked of the server.
  func lookForAdded() async { await act { try await $0.lookForAdded() } }

  /// Read again: something changed on this phone or another device. An older answer never takes the place of a newer
  /// one: a name put on while the next page is read would be lost.
  func look() async {
    asked += 1
    let no = asked
    if let now = (try? await rules.readPhoneAddWork()) ?? nil { show(now, asked: no) }
  }

  func show(_ now: Rules.PhoneAddWork, asked no: Int) {
    guard no > shown else { return }
    shown = no
    if sheet != now { sheet = now }
  }

  private func act(_ does: (Rules) async throws -> Void) async {
    try? await does(rules)
    await look()
  }

  func close() {
    working?.cancel()
    for wait in waits.values { wait.resume() }
    waits = [:]
    Task { [rules] in try? await rules.addWorkClosed() }
  }

  // MARK: Pages

  /// Gives the rules these files under a name, and waits until they have been read.
  private func give(_ files: [Data], straightening: Bool, _ start: (Rules, String) async throws -> Void) async {
    refused = nil
    count += 1
    let key = "given-\(count)"
    given[key] = Given(files: files, straightening: straightening)
    defer { reading = nil }
    guard (try? await start(rules, key)) != nil else { return }
    if isRead.remove(key) == nil { await withCheckedContinuation { waits[key] = $0 } }
  }

  func add(_ files: [Data], to student: Door.StudentId, straightening: Bool) async {
    reading = "Reading…"
    let isPDF = files.first?.starts(with: Data("%PDF-".utf8)) == true
    await give(files, straightening: straightening) { rules, key in
      let file = Rules.GivenFile(key: key, path: isPDF ? "PDF" : "Photos", type: "")
      try await rules.workGiven([file], studentId: student)
    }
  }

  func addShared(to student: Door.StudentId) async {
    await add(shared, to: student, straightening: true)
    if sheet?.shown.page.rows.first(where: { $0.studentId == student })?.own.files.isEmpty == false { shared = [] }
  }

  func split(_ files: [Data], straightening: Bool) async {
    reading = Rules.AddWorkLabels.opening
    await give(files, straightening: straightening) { rules, key in try await rules.scanOpened(key) }
    if let words = sheet?.shown.scan?.refusal, !words.isEmpty {
      refused = words
      await act { try await $0.scanClosed() }
    } else {
      shared = []
    }
  }

  /// Makes each picture the rules ask for, one after another, for as long as the sheet is open.
  private func makeWhatIsAsked() async {
    while !Task.isCancelled, let job = try? await rules.nextPageJob(), job.does != .end {
      let done = await made(job)
      try? await rules.pageJobDone(job.id, done: done)
      await look()
      guard job.does == .file || job.does == .scan else { continue }
      if let wait = waits.removeValue(forKey: job.of) { wait.resume() } else { isRead.insert(job.of) }
    }
  }

  private func made(_ job: Rules.PageJob) async -> Rules.PageJobDone {
    let door = teacher.door
    var done = Rules.PageJobDone(pages: [], changes: [], why: nil, codes: [])
    switch job.does {
    case .file, .scan:
      guard let now = given.removeValue(forKey: job.of) else { break }
      let isScan = job.does == .scan
      let read = await PageReading.read(now.files, scan: isScan, straightening: now.straightening) {
        [weak self] page, count in self?.reading = "Reading Page \(page) of \(count)…"
      }
      done.why = read.refused?.why
      if done.why == nil { (done.pages, done.changes) = (read.pages.map { $0.made(door) }, read.pages.map(\.change)) }
    case .turn:
      if let data = door.picture(job.of), let page = await PageReading.turned(data) { done.pages = [page.made(door)] }
    case .codes:
      if let data = door.picture(job.of) { done.codes = await PageReading.codes(data) }
    case .end: break
    }
    return done
  }

  /// A small picture, by its address.
  func thumb(_ address: String?) -> UIImage? {
    guard let address else { return nil }
    if let kept = small.object(forKey: address as NSString) { return kept }
    guard let image = teacher.door.picture(address).flatMap(UIImage.init(data:)) else { return nil }
    small.setObject(image, forKey: address as NSString)
    return image
  }
  func thumb(ofFile id: String) -> UIImage? { thumb(sheet?.pictures.first { $0.fileId == id }?.thumb) }
  func look(ofPage no: Double) -> Rules.SheetLook? { split?.looks.first { $0.no == no } }

  func top(ofPage no: Double) async -> UIImage? {
    guard let data = look(ofPage: no).flatMap({ teacher.door.picture($0.photo) }) else { return nil }
    return await PageReading.top(data)
  }

  // MARK: The scan

  /// One change to how the scan is cut: `at` is a piece, a page, a number of pages, or on and off.
  func cut(_ does: Rules.SplitDoes, _ at: Double) async { await act { try await $0.splitDid(does, at: at, to: 0) } }
  func cut(_ does: Rules.SplitDoes, _ isOn: Bool) async { await cut(does, isOn ? 1 : 0) }

  func name(_ piece: Rules.PieceShown, _ student: Door.StudentId) async {
    await act { _ = try await $0.nameChosen(piece.at, studentId: student) }
  }

  func fits(_ piece: Rules.PieceShown, _ letters: String) async -> [Rules.NameOffer] {
    (try? await rules.namesTyped(piece.at, letters: letters)) ?? []
  }

  /// Return takes a name only when the letters fit exactly one student, and an emptied box is nobody. Whether the box
  /// can go.
  func typed(_ piece: Rules.PieceShown, _ letters: String) async -> Bool {
    var isTaken = letters.trimmingCharacters(in: .whitespaces).isEmpty
    await act {
      let took = try await $0.nameKeyed(.tab, at: piece.at, letters: letters, lit: 0, isPicked: false)
      isTaken = isTaken || took.isTaken
    }
    return isTaken
  }

  /// Reads the name at the top of each piece with none, one after another, so it can be offered. A page with no words
  /// is called read after three tries, and never when the reading was stopped. A page Vision failed to read is never
  /// called read: after three failures it waits for the next reading (the pieces change, or the app comes back).
  func readNames(_ read: (Data, [String]) async -> [String]? = PageReading.topLines) async {
    var empty: [String: Int] = [:], failed: [String: Int] = [:]
    let names = (sheet?.shown.page.rows ?? []).flatMap { $0.name.split(separator: " ").map(String.init) }
    while !Task.isCancelled,
      let photo = sheet?.names.first(where: { !$0.toRead.isEmpty && failed[$0.toRead, default: 0] < 3 })?.toRead,
      let page = teacher.door.picture(photo)
    {
      guard let lines = await read(page, names) else {
        failed[photo, default: 0] += 1
        try? await Task.sleep(for: .milliseconds(300))
        continue
      }
      empty[photo, default: 0] += lines.isEmpty ? 1 : 0
      if lines.isEmpty, Task.isCancelled || empty[photo, default: 0] < 3 {
        try? await Task.sleep(for: .milliseconds(300))
        continue
      }
      await act { try await $0.phoneNameRead(photo, words: lines) }
    }
  }

  // MARK: The students

  func choose(_ student: Door.StudentId, _ choice: Rules.Choice) async {
    await act { try await $0.phoneWorkChosen(student, choice: choice) }
  }
  func pressPaper(_ student: Door.StudentId) async { await act { try await $0.paperDid(.press, studentId: student) } }
  func takeOff(_ file: String) async { await act { try await $0.phoneFileOff(file) } }
  func move(_ file: String, to student: Door.StudentId) async {
    await act { try await $0.phoneFileMoved(file, to: student) }
  }

  /// Add Work for N Students. `checked`: with the scan's named pieces.
  func add(checked: Bool) async {
    await add { checked ? try await $0.phoneCheckedAdded() : try await $0.addWorkPressed(false) }
  }
  /// Try Again, on one student's row.
  func addAgain(_ student: Door.StudentId) async { await add { try await $0.addAgainPressed(student, forId: nil) } }

  /// It may ask first, and it goes on by itself: the sheet follows it.
  private func add(_ start: @escaping @MainActor (Rules) async throws -> String) async {
    guard !isAdding else { return }
    isAdding = true
    let watching = Task {
      while !Task.isCancelled {
        await look()
        try? await Task.sleep(for: .milliseconds(300))
      }
    }
    await talking.follow(start)
    watching.cancel()
    await look()
    isAdding = false
    teacher.changed()
  }

  /// Leave Not In, for a student still not in after the others were added.
  func leave(_ student: Door.StudentId) async { await act { try await $0.paperDid(.leave, studentId: student) } }

  /// On Paper, for a student still not in after the others were added.
  func markOnPaper(_ student: Door.StudentId) async {
    await act { try await $0.paperDid(.now, studentId: student) }
    teacher.changed()
  }
}
