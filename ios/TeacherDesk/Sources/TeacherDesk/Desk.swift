import Foundation
import Observation
import TeacherKit
import TeacherReports

/// The open app: the door, the class on screen, and what every page needs to know. A screen reads what else it shows from
/// `door`, in `.task(id: desk.version)`. Nothing here works out a grade or a count. Signing in and out is in
/// Desk+Account.swift.
@MainActor @Observable
public final class Desk {
  public enum Phase: Equatable { case signIn, opening, open, failed }

  public internal(set) var phase = Phase.opening
  private(set) var classId: Door.ClassId?
  private(set) var classes: [Door.ClassChoice] = []
  private(set) var saving: Door.Saving?
  /// The saves that failed before they were queued, by name, until the same goes through or the dot is pressed.
  var lost: Set<String> = []
  /// There is no internet.
  private(set) var isOffline = false
  /// The server takes nothing more from this copy of the app: changes wait on this Mac for a newer one.
  private(set) var isTooOld = false
  /// The card that says so has been put away.
  var isUpdatePutAway = false
  /// A class is on its way: the page takes no changes until it is here.
  private(set) var isLocked = false
  /// Whether the student list is open: the teacher's own choice, kept with their account.
  private(set) var isListOpen = true
  /// Goes up whenever something a screen reads has changed, here or on the server.
  private(set) var version = 0
  /// The teacher's name. Nil in Demo Mode.
  private(set) var teacherName: String?
  /// The page on screen, or the student opened from the list. Add Work asks before it is left (AddWork/LeavingWork.swift).
  var place: Place {
    get { placed }
    set { if work == nil, !newValue.isAddWork { placed = newValue } else { go(to: newValue) } }
  }
  var placed = Place.page(.dashboard) { didSet { left(oldValue) } }
  /// Whose page was open last: the one selected in the list beside Bulletins.
  private(set) var lastStudent: LastStudent?
  /// What the page round a quiz keeps for it (Quizzes/QuizLink.swift).
  var besideQuiz = BesideQuiz()
  /// Told where the window was as it goes elsewhere: a page with changes not saved puts it back, and asks.
  @ObservationIgnored var mayLeave: @MainActor (Place) -> Void = { _ in }
  /// What is typed on a page and not saved, by name, and the question it asks (Frame/LeavingTyped.swift).
  var unsaved: Set<String> = []
  /// The page on screen, when it has a question of its own before the app quits.
  @ObservationIgnored weak var holding: (any HoldsQuitting)?
  var askingTyped: TypedQuestion?
  /// The note on screen, which the end of the session asks about (SignIn/ExpiredSession.swift).
  @ObservationIgnored weak var writing: Observing?
  var expired: ExpiredSession?
  /// They have just signed in again.
  var isRestored = false
  /// Add Work for the Class, while it is open.
  var work: AddWorkModel?
  /// The last one closing.
  @ObservationIgnored var closingWork: Task<Void, Never>?
  /// What the Gradebook opens narrowed to, for the class it was asked for. The page takes it as it opens.
  @ObservationIgnored var narrowing: (classId: Door.ClassId, filters: Rules.Filters)?
  /// What the Dashboard keeps while the class changes, or another page is on screen (Dashboard/DashboardKept.swift).
  private(set) var dashboard = DashboardKept()
  /// The files dropped for Add Work, until that page takes them.
  @ObservationIgnored var filesForWork: [URL] = []
  /// What Assignments opens on, for the class it was asked for, and how often it has been asked to.
  @ObservationIgnored var workLink: WorkLink?
  var workVisit = 0
  /// What Class Settings keeps while the teacher is on another tab, class or page.
  @ObservationIgnored var classSettings = SettingsKept()
  /// Assignments shows its calendar or Bulk Edit, which take the student list's room.
  var isListAway = false
  /// What a save of the assessment form left to do in other classes, and what it says, over whichever page is open.
  @ObservationIgnored lazy var saved = SavedWords(self)
  /// Reset Demo Data has been chosen, and has to be answered.
  var isAskingReset = false
  /// How the Student page's tabs are, for every student.
  let studentChoices = StudentChoices()
  /// What other pages last showed (Frame/LastAnswers.swift).
  let pages = LastAnswers()
  /// What Print Reports keeps while another page or class is open.
  let reportsKept = ReportsKept()
  /// The page beside the student list, for a name pressed there (Frame/ListPress.swift).
  let beside = ListBeside()
  /// Reporting's tab, and whose comment is open on Write Comments: nil for whoever was last.
  var isPrintingReports = false
  var commentOn: Door.StudentId?
  /// New Assessment is open, over whichever page.
  var making: NewAssessmentModel?
  /// The form left for a moment, to add grading categories in Class Settings, and the page it was over.
  var leftForm: (form: NewAssessmentModel, over: Place)?
  /// Add Observation is open over whichever page, from the Class menu.
  var observing: Observing?
  /// Goes up to give the box on Observations the keyboard.
  var noteTurns = 0
  /// What Observations and Bulletins are asked for as they open. Each page takes its own.
  var noteAsked: NoteAsked?
  var bulletinAsked: BulletinAsked?
  /// The assessment just made, until the Gradebook has shown its column.
  @ObservationIgnored var newest: Door.AssessmentId?
  /// The Gradebook as it was last on screen, for its next visit to start from.
  @ObservationIgnored var lastSheet: GradebookModel.Read?
  /// Report a Problem is open.
  var isReporting = false
  /// What is typed in it, kept while a teacher whose session ended signs in again.
  var reportTyped = ""
  /// To Grade is counted on the Dock icon (Frame/IconCount.swift).
  var isIconCounted = false
  /// macOS doesn't allow it, which has to be said.
  var isIconRefused = false
  @ObservationIgnored var iconCount: Task<Void, Never>?
  @ObservationIgnored var dock = DockIcon()
  /// Signing out would lose something, and has to be answered.
  var leaving: Leaving?
  /// Changes are on their way out before signing out, and the page takes no more.
  var isLeaving = false
  /// Saves the score still in its box, and waits for all that was asked before. The Gradebook's to say how.
  @ObservationIgnored var finish: @MainActor () async -> Void = {}
  /// The app is quitting: only what saves is done now. What the pages read again would keep it waiting.
  @ObservationIgnored var isQuitting = false
  /// When something was last kept on this Mac.
  @ObservationIgnored var lastKept = ContinuousClock.now
  /// The day the account just signed in to will be deleted: Restore or Continue Deletion has to be answered.
  var restoring: String?
  /// The sign-in screen: what is typed, and what it says.
  var steps: SignInSteps!

  let account: Account
  /// What the app's build packed from the web.
  let resources: Bundle
  private(set) var door: Door
  @ObservationIgnored private var engine: Engine
  @ObservationIgnored private let makeEngine: @MainActor (Store) -> Engine
  @ObservationIgnored private let stores: (own: Store, demo: Store)
  @ObservationIgnored private var isOnline = false
  /// Done once it is known whether there is internet.
  @ObservationIgnored private var firstWord = Task {}
  /// Whose classes were last on screen.
  @ObservationIgnored var lastTeacher: String?
  /// The reads of what the data layer holds, to tell one that comes back out of date.
  @ObservationIgnored private var reads = ReadOrder()
  /// The last of them, and whether the pages have still to hear of something new in it.
  @ObservationIgnored private var frame: Door.Frame?
  @ObservationIgnored private var hasUntold = false
  @ObservationIgnored private var tellingLater: Task<Void, Never>?
  /// The class picked, until it is ready to show. The one before it stays on screen.
  private var picked: Door.ClassId?
  /// It is ready, and shows with the next read of what the data layer holds.
  @ObservationIgnored private var hasArrived = false

  /// Demo Mode keeps its sample class in `demo`, apart from the teacher's own classes and unsent changes in `store`.
  /// `resources` holds door-pack.js and print-page.html, which the app's build makes (scripts/build-door-pack.mjs).
  /// `connection` says whether there is internet: once at the start, and whenever that changes.
  public init(
    account: Account, store: Store, demo: Store, resources: Bundle = .main,
    connection: AsyncStream<Bool> = Desk.connection()
  ) {
    BoxKeeper.start()
    RepeatPress.start()
    let (changes, tell) = AsyncStream.makeStream(of: Void.self, bufferingPolicy: .bufferingNewest(1))
    let hasNews = Locked(false)
    let (saves, hear) = AsyncStream.makeStream(of: (call: String, isKept: Bool).self)
    makeEngine = { store in
      Engine(
        store: store, host: account, resources: resources, pack: "door-pack",
        changed: { _, _ in
          hasNews.set(true)
          tell.yield()
        },
        savesMoved: { tell.yield() }, failed: CrashReports.engineError, saved: { hear.yield(($0, $1)) })
    }
    self.account = account
    self.resources = resources
    stores = (store, demo)
    engine = makeEngine(account.state == .demo ? demo : store)
    door = Door(engine)
    steps = SignInSteps(self)
    account.onNews = { [weak self] news in Task { await self?.heard(news) } }
    Task { [weak self] in
      for await _ in changes { await self?.changed(hasNews.swap(false)) }
    }
    Task { [weak self] in
      for await save in saves { self?.heard(of: save.call, isKept: save.isKept) }
    }
    let first = Task { [weak self] in
      for await online in connection {
        self?.connected(online)
        break
      }
    }
    firstWord = first
    Task { [weak self] in
      await first.value
      for await online in connection { self?.connected(online) }
    }
  }

  private func connected(_ online: Bool) {
    isOnline = online
    Task { [engine] in try? await engine.call("FullVisionTeacher.setOnline(\(online))") }
  }

  /// Opens the class last open, for the teacher who is signed in or in Demo Mode. Nobody is: the sign-in screen. A window
  /// closed and opened again finds it open already.
  public func open() async {
    guard phase == .opening || phase == .failed else { return }
    guard account.state != .signedOut else {
      phase = .signIn
      return
    }
    phase = .opening
    do { await show(try await restart()) } catch { fail(error) }
  }

  /// What is kept on this Mac for whoever is here now.
  var store: Store { account.state == .demo ? stores.demo : stores.own }

  /// A fresh engine, as a page loaded fresh: nothing of the last teacher stays in memory, and nothing still on its way
  /// to them is written. `wiping` is emptied too.
  @discardableResult
  func restart(wiping: Store? = nil) async throws -> Door {
    pages.empty()
    let (old, fresh) = (engine, makeEngine(store))
    engine = fresh
    door = Door(fresh)
    await old.stop()
    wiping?.wipe()
    try await fresh.start()
    await firstWord.value
    _ = try await fresh.call("FullVisionTeacher.setOnline(\(isOnline))")
    return Door(fresh)
  }

  /// Shows what `door` opens on.
  func show(_ door: Door) async {
    let mine = engine
    do {
      var door = door
      if account.state == .demo {
        _ = try await door.isDemo() ? door.openFullVision() : door.openDemo()
      } else {
        // A sample class the first Mac app kept here must not open as the teacher's own.
        if try await door.isDemo() { door = try await restart(wiping: store) }
        _ = try await door.openSignedIn()
      }
      await changed()
      isListOpen = (try? await door.readRosterOpen()) ?? true
      guard self.door.isSame(as: door) else { return }
      phase = .open
      startIconCount()
    } catch { if engine === mine { fail(error) } }
  }

  /// One stopped by another taking its place says nothing: the other decides what shows.
  private func fail(_ error: any Error) {
    if error as? Engine.Failure != .stopped { phase = .failed }
  }

  /// Nothing of a class stays on screen.
  func empty() {
    (lost, picked, hasArrived, frame) = ([], nil, false, nil)
    (classId, classes, saving, teacherName) = (nil, [], nil, nil)
    (isOffline, isTooOld, isUpdatePutAway) = (false, false, false)
    (isLocked, isAskingReset, isReporting, leaving, restoring) = (false, false, false, nil, nil)
    (making, leftForm, lastSheet) = (nil, nil, nil)
    (newest, commentOn, isPrintingReports) = (nil, nil, false)
    (dashboard, filesForWork, work) = (DashboardKept(), [], nil)
    (observing, noteAsked, bulletinAsked, lastStudent) = (nil, nil, nil, nil)
    answerTyped(false)
    (unsaved, reportsKept.drafts, expired) = ([], [:], nil)
    classSettings = SettingsKept()
    pages.empty()
    finish = {}
    stopIconCount()
  }

  /// The data layer hears that the teacher has a new token, and sends what waited for one.
  func tellRefreshed() async { _ = try? await engine.call("FullVisionTeacher.sessionChanged('TOKEN_REFRESHED')") }

  /// The window is in front again: the open class is checked for news.
  public func shown() async {
    guard phase == .open else { return }
    _ = try? await engine.call("document.dispatchEvent(new Event('visibilitychange'))")
  }

  func keepList(open: Bool) async {
    isListOpen = open
    try? await door.setRosterOpen(open)
  }

  /// What is on screen takes no press and no key: another class is on its way, or the teacher is signing out.
  var isWaiting: Bool { picked != nil || isLocked || isLeaving }

  /// The class picked last is the one that opens, the one on screen among them.
  func openClass(_ id: Door.ClassId) async {
    guard id != picked ?? classId, await mayLeaveWork() else { return }
    if case .student = place, await !mayLoseTyped(StudentModel.typed) { return }
    (picked, hasArrived) = (id, false)
    _ = try? await door.openClass(id)
    guard picked == id else { return }  // Another was picked since, and shows when it is ready.
    hasArrived = true
    // A newer read takes the place of this one, and may have to be waited for.
    while picked == id { await changed() }
  }

  /// The class on screen and the page it is on change at once, and only then can anything be done again.
  private func take(_ now: Door.ClassId?) {
    guard picked == nil || hasArrived else { return }
    if picked != nil, classId != now {
      switch place {
      case .student, .addWork, .quiz: place = .page(.dashboard)
      case .page, .classSettings, .starters: break
      }
      commentOn = nil
    }
    if classId != now { classId = now }
    (picked, hasArrived) = (nil, false)
  }

  /// Reads what the data layer holds now. Reads overlap, since each change asks for one, and an older one can come
  /// back last: on a busy Mac a read taken before the class had opened once came back after it, and closed it.
  /// Without `hasNews` only the saves have moved on, which is the sync dot's: the pages read once, when they have settled.
  private func changed(_ hasNews: Bool = true) async {
    guard !isQuitting else { return }
    let read = reads.start()
    if hasNews { hasUntold = true }
    let now = try? await door.readFrame()
    guard reads.take(read) else { return }
    if now?.isSameButSaves(as: frame) != true { hasUntold = true }
    frame = now
    take(now?.classId)
    show(now)
    if hasUntold { tellPages() } else { tellPagesLater() }
  }

  /// Only what differs, so that nothing on screen is drawn again for the same.
  private func show(_ now: Door.Frame?) {
    if let choices = now?.classes, classes != choices { classes = choices }
    if let state = now?.saving, saving != state { saving = state }
    if let offline = now?.isOffline, isOffline != offline { isOffline = offline }
    if let tooOld = now?.isTooOld, isTooOld != tooOld { isTooOld = tooOld }
    if let locked = now?.isLocked, isLocked != locked { isLocked = locked }
    if teacherName != now?.teacherName { teacherName = now?.teacherName }
  }

  private func tellPages() {
    tellingLater?.cancel()
    (hasUntold, tellingLater) = (false, nil)
    version += 1
    countIcon()
  }

  /// A page can show what is still to be sent, or what the server made of it. Several of these come with every save.
  private func tellPagesLater() {
    guard tellingLater == nil else { return }
    tellingLater = Task {
      try? await Task.sleep(for: .seconds(1))
      if !Task.isCancelled { tellPages() }
    }
  }
}

extension Desk {
  private func left(_ was: Place) {
    if case .student(let id) = placed, let classId { lastStudent = LastStudent(classId: classId, id: id) }
    mayLeave(was)
  }

  func resetDemo() async {
    closeWork()
    place = .page(.dashboard)
    try? await door.resetDemo()
    pages.empty()
    await changed()
  }
}

/// A student whose page has been open, in the class it was open in.
struct LastStudent: Equatable {
  let classId: Door.ClassId
  let id: Door.StudentId
}

/// Where the teacher is.
enum Place: Hashable {
  case page(Page)
  case student(Door.StudentId)
  /// A class's own settings, which needn't be the open class's.
  case classSettings(Door.ClassId, tab: String)
  case starters
  /// Add Work for the Class, on one assessment.
  case addWork(Door.AssessmentId)
  case quiz(QuizLink)

  var isAddWork: Bool { if case .addWork = self { true } else { false } }
  /// The student list never goes beside it.
  var hasNoList: Bool { if case .quiz = self { true } else { self == .starters } }
}
