import AppKit
import Observation
import TeacherKit

private typealias Labels = Rules.AddWorkLabels

/// Add Work for the Class while it is open. The files, their pages and what became of them are kept in the app's engine
/// (features/add-work/mac): this gives it files, makes the pictures it asks for, says what was pressed, and shows what the
/// page rules answer. It is the desk's, so closing the window loses nothing.
@MainActor @Observable
final class AddWorkModel {
  /// Pages to look at full size.
  struct Viewed: Identifiable {
    let id = UUID()
    let title: String
    let pages: [(look: Rules.PageLook, name: String)]
    var at: Int
  }

  /// Asked before something is lost.
  struct Leaving: Identifiable {
    let id = UUID()
    let title: String
    let message: String
    let no: String
    let answer: @MainActor (Bool) -> Void
  }

  let desk: Desk
  let classId: Door.ClassId
  let assessmentId: Door.AssessmentId
  /// The page underneath.
  let from: Place
  /// Opened from the Work Wall over that page.
  let isFromWall: Bool
  private(set) var shown: Rules.AddWorkShown?
  let talking: Talking
  var viewed: Viewed?
  var leaving: Leaving?
  var grader: Grader?
  /// The file held by the pointer, or the page of the scan, and what it is over.
  @ObservationIgnored var heldFile: String?
  @ObservationIgnored var heldPage: Int?
  /// The student files are held over, and whether they were on another already. Nil for the student: over the page.
  private(set) var over: (student: Door.StudentId?, isMove: Bool)?
  /// The files given, by the names the rules know them by.
  @ObservationIgnored private var files: [String: URL] = [:]
  @ObservationIgnored private var given = 0
  /// Folders whose files are read, which macOS opens only while this holds them.
  @ObservationIgnored private var opened: [URL] = []
  /// Dropped on the page before this one: taken once there is a class to match them to.
  @ObservationIgnored private var handed: [URL]
  @ObservationIgnored private var turn: Task<Void, Never>?
  @ObservationIgnored private var working: Task<Void, Never>?
  @ObservationIgnored private let pictures = NSCache<NSString, NSImage>()

  init(_ desk: Desk, _ classId: Door.ClassId, _ assessmentId: Door.AssessmentId, from: Place, isFromWall: Bool = false)
  {
    (self.desk, self.classId, self.assessmentId, self.from) = (desk, classId, assessmentId, from)
    self.isFromWall = isFromWall
    talking = Talking(desk)
    handed = desk.filesForWork
    desk.filesForWork = []
    // Enough for a class's pages in sight, and a scan's.
    pictures.totalCostLimit = 200_000_000
    act { [classId, assessmentId, last = desk.closingWork] in
      await last?.value
      try await $0.addWorkOpened(classId, assessmentId: assessmentId)
    }
    working = Task { [weak self] in await self?.makeWhatIsAsked() }
    Task { [weak self] in
      await self?.turn?.value
      try? await self?.rules.lookForAdded()
    }
  }

  private var rules: Rules { desk.door.rules }
  var page: Rules.AddWorkPage? { shown?.page }
  var isRunning: Bool { shown?.isRunning == true }

  // MARK: Reading

  func read() async {
    guard let now = (try? await rules.readAddWorkShown()) ?? nil else { return }
    if shown != now { shown = now }
    if !handed.isEmpty, now.page.nobody == nil {
      let files = handed
      handed = []
      give(files, to: nil)
    }
  }

  /// One thing at a time, in the order asked, and then what the page says after it.
  func act(_ does: @escaping @MainActor (Rules) async throws -> Void) {
    let last = turn
    turn = Task {
      await last?.value
      try? await does(rules)
      await read()
    }
  }

  func lookAgain() {
    Task {
      try? await desk.door.trySavingAgain()
      try? await rules.lookForAdded()
      await read()
    }
  }

  // MARK: Files

  func hold(over student: Door.StudentId?, isMove: Bool) {
    if over?.student != student || over?.isMove != isMove || over == nil { over = (student, isMove) }
  }
  func letGo() { if over != nil { over = nil } }

  /// Files or folders for a student, or for the page to match. A folder is never one student's, wherever it lands.
  func give(_ urls: [URL], to student: Door.StudentId?) {
    guard !urls.isEmpty, !isRunning else { return }
    guard urls.contains(where: WorkFiles.isFolder) else {
      return add(urls.map { WorkFiles.Found(url: $0, path: $0.lastPathComponent) }, to: student)
    }
    for url in urls where url.startAccessingSecurityScopedResource() { opened.append(url) }
    act { try await $0.folderLooked(true) }
    Task {
      let found = await Task.detached { WorkFiles.inside(urls) }.value
      act { try await $0.folderLooked(false) }
      add(found, to: nil)
    }
  }

  private func add(_ found: [WorkFiles.Found], to student: Door.StudentId?) {
    let named = found.map { file in
      given += 1
      files["given-\(given)"] = file.url
      return Rules.GivenFile(key: "given-\(given)", path: file.path, type: WorkFiles.type(of: file.url))
    }
    act { try await $0.workGiven(named, studentId: student) }
  }

  /// One PDF of the whole pile, whatever it is called.
  func split(_ url: URL) {
    given += 1
    let key = "given-\(given)"
    files[key] = url
    act { try await $0.scanOpened(key) }
  }

  // MARK: Pictures

  /// Makes each picture the rules ask for, one after another, for as long as the page is open.
  private func makeWhatIsAsked() async {
    await turn?.value
    while !Task.isCancelled, let job = try? await rules.nextPageJob(), job.does != .end {
      let done = await made(job)
      try? await rules.pageJobDone(job.id, done: done)
      await read()
    }
  }

  private func made(_ job: Rules.PageJob) async -> Rules.PageJobDone {
    let door = desk.door
    var done = Rules.PageJobDone(pages: [], changes: [], why: nil, codes: [])
    switch job.does {
    case .file:
      guard let url = files.removeValue(forKey: job.of) else { break }
      let made = await Task.detached { WorkMaking.file(url) }.value
      (done.pages, done.why) = (made.pages.map { WorkMaking.held($0, by: door) }, made.why)
    case .scan:
      if let url = files.removeValue(forKey: job.of) { done = await scan(url) }
    case .turn:
      guard let data = door.picture(job.of) else { break }
      let page = await Task.detached { WorkMaking.turned(data, isHalf: job.isHalf) }.value
      done.pages = page.map { [WorkMaking.held($0, by: door)] } ?? []
    case .codes:
      if let data = door.picture(job.of) { done.codes = await Task.detached { WorkMaking.codes(on: data) }.value }
    case .end: break
    }
    return done
  }

  /// Page by page, and no further once the scan has been closed.
  private func scan(_ url: URL) async -> Rules.PageJobDone {
    var done = Rules.PageJobDone(pages: [], changes: [], why: nil, codes: [])
    let reader = WorkMaking.Scan()
    let (count, why) = await reader.open(url)
    guard why == nil else {
      done.why = why
      return done
    }
    for number in 1...count {
      guard (try? await rules.scanStepped(false, page: Double(number), pages: Double(count))) == true else {
        return done
      }
      await read()
      guard let (page, change) = await reader.page(number) else {
        return Rules.PageJobDone(pages: [], changes: [], why: .unreadable, codes: [])
      }
      done.pages.append(WorkMaking.held(page, by: desk.door))
      done.changes.append(change)
    }
    return done
  }

  /// A page's picture. `isTop`: only the part where the name is written.
  func picture(_ address: String, isTop: Bool = false) async -> NSImage? {
    let key = (address + (isTop ? "|top" : "")) as NSString
    if let kept = pictures.object(forKey: key) { return kept }
    guard let data = desk.door.picture(address) else { return nil }
    let made = await Task.detached { isTop ? WorkMaking.top(of: data) : WorkMaking.image(data) }.value
    guard let made else { return nil }
    let image = NSImage(cgImage: made, size: NSSize(width: made.width, height: made.height))
    pictures.setObject(image, forKey: key, cost: made.bytesPerRow * made.height)
    return image
  }

  func looks(of fileId: String) -> [Rules.PageLook] { shown?.looks.first { $0.fileId == fileId }?.pages ?? [] }

  func see(_ fileId: String, named name: String) {
    let pages = looks(of: fileId).enumerated().map { ($1, "Page \($0 + 1)") }
    if !pages.isEmpty { viewed = Viewed(title: name, pages: pages, at: 0) }
  }

  // MARK: Adding

  func add() { follow { try await $0.addWorkPressed(false) } }
  func addAgain() { follow { try await $0.addWorkPressed(true) } }
  func addAgain(_ student: Door.StudentId, for other: Door.AssessmentId?) {
    follow { try await $0.addAgainPressed(student, forId: other) }
  }

  /// It may ask first, and it goes on by itself: the page follows each change.
  private func follow(_ start: @escaping @MainActor (Rules) async throws -> String) {
    Task {
      await turn?.value
      await talking.follow(start)
      await read()
    }
  }

  // MARK: Leaving

  private func ask(_ title: String, _ message: String, no: String) async -> Bool {
    // One question at a time.
    guard leaving == nil else { return false }
    return await withCheckedContinuation { done in
      leaving = Leaving(title: title, message: message, no: no) { done.resume(returning: $0) }
    }
  }

  func answer(_ asked: Leaving, _ yes: Bool) {
    guard leaving?.id == asked.id else { return }
    leaving = nil
    asked.answer(yes)
  }

  /// Asks before the scan is closed with pieces left.
  func leaveScan() async -> Bool {
    if let loses = shown?.scan?.loses, !loses.isEmpty {
      guard await ask(Labels.leaveScan, loses, no: Labels.keepSplitting) else { return false }
    }
    if shown?.scan != nil { act { try await $0.scanClosed() } }
    return true
  }

  /// Never while it is adding. The page is read again first: a file may have been dropped since.
  func mayLeave() async -> Bool {
    var last: Task<Void, Never>?
    repeat {
      last = turn
      await last?.value
    } while last != turn
    await read()
    guard !isRunning, await leaveScan() else { return false }
    guard let loses = page?.loses, !loses.isEmpty else { return true }
    return await ask(Labels.leaveTitle, loses, no: Labels.keepAdding)
  }

  /// The page is gone. The rules let every file go.
  func close() -> Task<Void, Never> {
    working?.cancel()
    for url in opened { url.stopAccessingSecurityScopedResource() }
    opened = []
    let last = turn
    return Task { [rules] in
      await last?.value
      try? await rules.addWorkClosed()
    }
  }

  // MARK: Grading

  /// The Grader, on the students just added in the scan's order. Another class is opened first.
  func grade(_ asked: Rules.GradeInOrder) {
    guard asked.classId == classId else {
      let link = WorkLink(classId: asked.classId, open: asked.assessmentId, grade: asked.studentIds)
      desk.closeWork()
      return desk.openWork(link)
    }
    guard grader == nil, let first = asked.studentIds.first else { return }
    let place = Rules.GraderPlace(
      classId: classId, assessmentId: assessmentId, studentId: first, order: asked.studentIds, byGroup: false,
      opened: nil, show: .all)
    Task {
      grader = await Grader.open(place, desk)
      guard desk.work === self else { return }
      // Quitting and signing out save what is being typed in it.
      desk.finish = { [weak grader] in await grader?.finish() }
    }
  }
}
