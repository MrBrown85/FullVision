import AppKit
import Observation
import TeacherKit

/// What a student handed in, while the Grader is open: whether it has its half of the page, and the pictures of its
/// pages. Each is kept under the student and the page it was asked for, so one that comes late is only ever shown for
/// them (features/grader/web/pictures.ts and useSide.ts).
@MainActor @Observable
final class StudentWork {
  struct Page: Hashable {
    let cell: Door.Cell
    let id: Door.PageId
    let size: Door.PictureSize
  }

  enum Picture { case opening, failed, here(NSImage) }

  private enum Again { case no, asked, answered }

  /// The halves stay as they were when the grade opened, so no level moves from under the pointer as the class's list of
  /// work comes.
  private(set) var isBeside: Bool
  /// It has had its half since the Grader opened: the page is wide from then on.
  private(set) var wasBeside: Bool
  private(set) var pictures: [Page: Picture] = [:]
  @ObservationIgnored private var cell: Door.Cell
  @ObservationIgnored private var hasWork: Bool
  /// Try Again was pressed where the work has no half: what it brings may take one.
  @ObservationIgnored private var again = Again.no
  /// The pictures held, the longest unseen first.
  @ObservationIgnored private var held: [Page] = []
  @ObservationIgnored private var onScreen: Set<Page> = []
  @ObservationIgnored private var near: Task<Void, Never>?
  private let door: Door
  /// How it is laid out, and what is marked on it.
  let look: WorkLook
  /// The rubric's edge beside it.
  let edge: WorkEdge
  /// The recording that came in, in place of pages.
  let listening: Listening
  /// A comment on a recording has the keyboard.
  @ObservationIgnored var isWritingMoment = false
  /// A box of the work's own has the keyboard: a note, a comment on the writing, or one on a recording.
  var isWriting: Bool { isWritingMoment || listening.asking != nil || look.scroll?.isWriting == true }

  /// Whole and small together: a whole page is about half a megabyte.
  private static let kept = 60

  init(_ desk: Desk, _ shown: Rules.GraderShown) {
    (door, listening) = (desk.door, Listening(desk))
    cell = shown.cell
    (look, edge) = (WorkLook(door, shown.workCell), WorkEdge(door.rules))
    (hasWork, isBeside, wasBeside) = (shown.work != nil, shown.work != nil, shown.work != nil)
    edge.hasGoneSmall = { [look] in look.openWide() }
    look.follow(shown)
    askFor(shown)
    Task { await listening.follow(shown) }
  }

  /// Each page small, which comes sooner, and whole.
  private func askFor(_ shown: Rules.GraderShown) {
    let pages = shown.work?.pages ?? []
    onScreen = Set(
      pages.flatMap { page in
        [Door.PictureSize.page, .thumb].map { Page(cell: shown.workCell, id: page.id, size: $0) }
      })
    for page in onScreen where pictures[page] == nil {
      if page.size == .thumb, case .here = picture(Page(cell: page.cell, id: page.id, size: .page)) { continue }
      ask(page)
    }
  }

  /// The page as it now is.
  func follow(_ shown: Rules.GraderShown, at place: Rules.GraderPlace) {
    hasWork = shown.work != nil
    if shown.cell != cell || (again != .no && isBeside != hasWork) {
      (cell, again) = (shown.cell, .no)
      if isBeside != hasWork { isBeside = hasWork }
      if hasWork, !wasBeside { wasBeside = true }
    } else if again == .answered {
      again = .no
    }
    look.follow(shown)
    askFor(shown)
    Task { await listening.follow(shown) }
    fetchNear(place, after: shown)
  }

  /// Another piece of a run: its work is seen afresh.
  func beginPiece() { look.beginPiece() }

  /// The teacher asked for the work, so the levels may move to make room for it.
  func open() { (isBeside, wasBeside) = (true, true) }

  func tryAgain() {
    again = .asked
    Task {
      try? await door.lookAgain(cell.classId)
      if again == .asked { again = .answered }
    }
  }

  // MARK: Pictures

  func picture(_ page: Page) -> Picture { pictures[page] ?? .opening }

  /// One seen already isn't fetched again, and one that failed is.
  func ask(_ page: Page) {
    if let had = pictures[page] {
      held.removeAll { $0 == page }
      held.append(page)
      guard case .failed = had else { return }
    } else {
      held.append(page)
    }
    pictures[page] = .opening
    Task {
      pictures[page] = await fetch(page).map(Picture.here) ?? .failed
      makeRoom()
    }
  }

  private func fetch(_ page: Page) async -> NSImage? {
    guard let address = try? await door.openPicture(page.cell, pageId: page.id, size: page.size) else { return nil }
    let data = door.take(address)
    try? await door.letGo(address)
    return data.flatMap { NSImage(data: $0) }
  }

  private func makeRoom() {
    for page in held where held.count > Self.kept && !onScreen.contains(page) {
      if case .opening = picture(page) { continue }
      held.removeAll { $0 == page }
      pictures[page] = nil
    }
  }

  /// The students on each side, fetched once this one's pages are here.
  private func fetchNear(_ place: Rules.GraderPlace, after shown: Rules.GraderShown) {
    let own = (shown.work?.pages ?? []).map { Page(cell: shown.workCell, id: $0.id, size: .page) }
    near?.cancel()
    guard shown.work != nil else { return }
    near = Task {
      while own.contains(where: { if case .opening = picture($0) { true } else { false } }) {
        guard (try? await Task.sleep(for: .milliseconds(200))) != nil else { return }
      }
      for one in (try? await door.rules.nearPages(place)) ?? [] where !Task.isCancelled {
        let page = Page(cell: one.cell, id: one.id, size: .page)
        if pictures[page] == nil { ask(page) }
      }
    }
  }
}
