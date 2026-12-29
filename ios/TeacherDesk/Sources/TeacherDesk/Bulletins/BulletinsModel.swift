import Foundation
import Observation
import TeacherKit

/// What another page, or the menu, asks Bulletins for as it opens.
enum BulletinAsked: Equatable {
  /// The box open, with the keyboard in it.
  case write
  /// This bulletin, scrolled to and outlined.
  case open(Door.BulletinId)
  /// The same, with who has seen it open under it.
  case seen(Door.BulletinId)
}

extension Desk {
  func openBulletins(_ asked: BulletinAsked? = nil) { (bulletinAsked, place) = (asked, .page(.bulletins)) }
}

/// One class's Bulletins as they are on screen: the feed, and the box to write in. Every word, and what each press does to
/// the box, is the page rules' (features/bulletins/model). The box is kept there, so another page or class leaves it as it
/// was, and one on its way with its files ends in its own class.
@MainActor @Observable
final class BulletinsModel {
  /// One picture, full size.
  struct Picture: Identifiable {
    let id = UUID()
    let name: String
    let data: Data
  }

  let desk: Desk
  let classId: Door.ClassId
  private(set) var shown: Rules.BulletinsPage?
  /// The bulletins it opened with are on screen, so one that comes now is new.
  private(set) var isSettled = false
  @ObservationIgnored private var hasRead = false
  private(set) var box: Rules.BoxNow?
  /// Goes up as one is deleted: the bar at the top then takes the keyboard.
  private(set) var deletes = 0
  /// What is in the box as the teacher has it: here at once, and the rules' answer follows.
  private(set) var words: Door.BulletinWords?
  /// Go up to give the words, or Link Address, the keyboard.
  private(set) var wordsTurns = 0
  private(set) var linkTurns = 0
  /// The bulletins whose list of who has seen them is open, on this visit.
  private(set) var seenOpen: Set<Door.BulletinId> = []
  /// What went wrong with each, until something else is done to it.
  private(set) var problems: [Door.BulletinId: String] = [:]
  /// The one a link has just led to, for four seconds.
  private(set) var arrived: Door.BulletinId?
  /// Asked before each is done.
  var deleting: Rules.BulletinShown?
  var puttingBack: Rules.NotPosted?
  var picture: Picture?
  var previewing: StudentPreview?
  @ObservationIgnored private var turn: Task<Void, Never>?
  @ObservationIgnored private var making: Task<Void, Never>?
  @ObservationIgnored private var leaving: Task<Void, Never>?
  /// Changes to the words still on their way to the rules.
  @ObservationIgnored private var typing = 0

  private var rules: Rules { desk.door.rules }

  init(_ desk: Desk, _ classId: Door.ClassId) { (self.desk, self.classId) = (desk, classId) }

  /// A server with no bulletins takes none.
  var canWrite: Bool { shown.map { $0.state != .missing } ?? false }
  var isWriting: Bool { box?.isOpen == true }

  func read() async throws {
    guard !desk.isLocked else { return }
    // The box first, since it is only what is in it now that may be typed on.
    if shown == nil, let last = desk.pages.last(Rules.BulletinsPage.self, in: classId) {
      await readBox()
      if !Task.isCancelled { shown = last }
    }
    let now = try await rules.readBulletinsPage(classId)
    guard !Task.isCancelled else { return }
    let wasHere = hasRead && shown?.state == .here
    hasRead = true
    desk.pages.keep(now, in: classId)
    if isSettled != wasHere { isSettled = wasHere }
    if shown != now { shown = now }
    await readBox()
    answer()
  }

  private func readBox() async {
    guard let now = try? await rules.readBoxNow(classId) else { return }
    if box != now { box = now }
    // What is typed meanwhile is on its way there.
    if typing == 0, words != now.words { words = now.words }
  }

  /// One thing at a time: Post waits for the last key.
  private func inTurn(_ work: @escaping @MainActor () async -> Void) {
    let last = turn
    turn = Task {
      await last?.value
      await work()
    }
  }

  // MARK: The box

  func write(_ edit: (inout Door.BulletinWords) -> Void) {
    guard var next = words else { return }
    edit(&next)
    guard next != words else { return }
    words = next
    typing += 1
    inTurn { [self] in
      try? await rules.boxWrote(classId, words: next)
      typing -= 1
      await readBox()
    }
  }

  func open(atLink: Bool = false) {
    inTurn { [self] in
      try? await rules.boxOpened(classId, hasLink: atLink)
      await readBox()
      if atLink { linkTurns += 1 } else { wordsTurns += 1 }
    }
  }

  func cancel() { change { [classId] in try await $0.boxCancelled(classId) } }
  func undoCancel() {
    change { [classId] in try await $0.boxRestored(classId) }
    inTurn { [self] in wordsTurns += 1 }
  }
  func forgetCancelled() { change { [classId] in try await $0.boxForgotten(classId) } }
  func remove(_ file: Rules.FileInBox) { change { [classId] in try await $0.fileRemoved(classId, file: file) } }
  func putBack(_ key: String) { change { [classId] in try await $0.putBack(classId, key: key, isTold: false) } }

  func dismiss(_ key: String) {
    inTurn { [self] in
      try? await desk.door.dropReturned(classId, key: key)
      await readBox()
    }
  }

  private func change(_ does: @escaping @MainActor (Rules) async throws -> Void) {
    inTurn { [self] in
      try? await does(rules)
      await readBox()
    }
  }

  /// Posts it, or saves the edit. The wait for the server holds nothing else up.
  func send() {
    inTurn { [self] in
      guard box?.canPost == true else { return }
      Task { [self] in
        if let refused = (try? await rules.boxSent(classId)) ?? nil { problems[refused.id] = refused.why }
        await readBox()
      }
    }
  }

  /// Makes each into pages, one after another: a PDF's take much memory.
  func add(_ files: [URL]) {
    guard !files.isEmpty, box?.isBusy != true else { return }
    if !isWriting { open() }
    change { [classId] in try await $0.filesComing(classId, count: Double(files.count)) }
    let last = making
    making = Task { [self] in
      await last?.value
      for file in files { await add(file) }
    }
  }

  private func add(_ file: URL) async {
    let door = desk.door
    switch await Task.detached(operation: { MadePages.read(file) }).value {
    case .refused(let why): change { [classId] in try await $0.fileCame(classId, made: nil, refused: why) }
    case .made(let kind, let pages):
      let held = pages.map {
        Door.MadeBulletinPage(
          picture: door.hold($0.picture), pictureBytes: Double($0.picture.count), thumb: door.hold($0.thumb),
          thumbBytes: Double($0.thumb.count))
      }
      let made = try? await door.holdBulletinFile(file.lastPathComponent, kind: kind, pages: held)
      change { [classId] in try await $0.fileCame(classId, made: made, refused: made == nil ? .unreadable : nil) }
    }
  }

  // MARK: The cards

  func edit(_ id: Door.BulletinId) {
    inTurn { [self] in
      guard (try? await rules.editInBox(classId, id: id)) == true else { return }
      problems[id] = nil
      await readBox()
      wordsTurns += 1
    }
  }

  func pin(_ bulletin: Door.Bulletin) {
    act(bulletin.id) { [classId] in try await $0.pinBulletin(classId, id: bulletin.id, isPinned: !bulletin.isPinned) }
  }

  func delete(_ id: Door.BulletinId) {
    act(id) { [classId] in
      try await $0.removeBulletin(classId, id: id)
    } done: { [weak self] in
      self?.deletes += 1
    }
  }

  func takeBack(_ bulletin: Door.Bulletin) {
    Task { _ = try? await desk.door.takeBack(classId, key: bulletin.takeBackKey) }
  }

  private func act(
    _ id: Door.BulletinId, _ does: @escaping @MainActor (Door) async throws -> Door.Answer,
    done: @escaping @MainActor () -> Void = {}
  ) {
    problems[id] = nil
    Task {
      guard let why = try? await does(desk.door).why else { return }
      if why.isEmpty { done() } else { problems[id] = why }
    }
  }

  func say(_ why: String, of id: Door.BulletinId) { problems[id] = why.isEmpty ? nil : why }

  /// Assignments, at the work it is linked to.
  func openWork(_ id: Door.AssessmentId) { desk.openWork(WorkLink(classId: classId, open: id)) }

  /// The student page on Bulletins, as the student selected in the list has it, or the first by last name.
  func preview() {
    Task {
      let students = try? await desk.door.readStudents(classId, order: .lastName)
      let last = desk.lastStudent.flatMap { $0.classId == classId ? $0.id : nil }
      if previewing == nil, let one = students?.first(where: { $0.id == last }) ?? students?.first {
        previewing = StudentPreview(desk, classId, one.id, one.name, tab: .bulletins)
      }
    }
  }

  func toggleSeen(_ id: Door.BulletinId) {
    problems[id] = nil
    seenOpen.formSymmetricDifference([id])
  }

  // MARK: What it was opened for

  /// Answered once each: a bulletin that isn't here yet is waited for.
  func answer() {
    guard let asked = desk.bulletinAsked, let shown else { return }
    let id: Door.BulletinId
    switch asked {
    case .write:
      desk.bulletinAsked = nil
      return canWrite ? open() : ()
    case .open(let one): id = one
    case .seen(let one): id = one
    }
    guard shown.feed.sections.contains(where: { $0.cards.contains { $0.bulletin.id == id } }) else { return }
    desk.bulletinAsked = nil
    if case .seen = asked { seenOpen.insert(id) }
    arrived = id
    leaving?.cancel()
    leaving = Task {
      try? await Task.sleep(for: .seconds(4))
      if !Task.isCancelled { arrived = nil }
    }
  }

  // MARK: Pictures

  func data(_ card: Rules.BulletinShown, _ file: Rules.BulletinFileShown, page: Int) async -> Data? {
    let door = desk.door
    let address = try? await door.bulletinPicture(
      classId, bulletinId: card.bulletin.id, fileId: file.id, page: Double(page))
    return address.flatMap { $0 }.flatMap { door.picture($0) }
  }

  /// The page has gone: no picture of it is held.
  func left() { Task { try? await desk.door.letGoOfPictures() } }
}
