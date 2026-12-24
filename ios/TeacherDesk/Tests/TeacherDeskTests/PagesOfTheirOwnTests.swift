import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// A page drawn by WebKit is opened once, however often it is asked for before it is there: the box shows the first, and
/// what is done with a second is done where no one sees it.
@MainActor
struct PagesOfTheirOwnTests {
  let mac: OneMac
  init() throws { mac = try OneMac() }

  /// Asked for twelve times as it opens, five milliseconds apart: every page it had meanwhile.
  private func seen<Page: AnyObject>(
    _ read: @escaping @MainActor () async -> Void, _ page: () -> Page?
  ) async throws -> [Page] {
    var reading = 12
    for wait in 0..<reading {
      Task {
        try? await Task.sleep(for: .milliseconds(wait * 5))
        await read()
        reading -= 1
      }
    }
    var pages: [Page] = []
    while reading > 0 {
      if let now = page(), pages.last !== now { pages.append(now) }
      try await Task.sleep(for: .milliseconds(1))
    }
    if let last = page(), pages.last !== last { pages.append(last) }
    return pages
  }

  // One student's recording and then another's, before the first is there to play.
  @Test func recordingsHaveOnePageToPlayIn() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    var all: [Rules.GraderShown] = []
    let grader = try await page.open("sci8a22") { $0.recording?.parts.isEmpty == false }
    for _ in page.grid.shown.sheet.rows {
      if grader.shown.work?.recording?.parts.isEmpty == false { all.append(grader.shown) }
      guard all.count < 2, grader.shown.bar.next.studentId != nil else { break }
      let was = grader.shown.cell
      grader.step(\.next)
      try await until { grader.shown.cell != was }
    }
    try #require(all.count == 2)
    let listening = Listening(page.desk)
    var turn = 0
    let pages = try await seen {
      turn += 1
      await listening.follow(all[turn % 2])
    } _: {
      listening.sound
    }
    #expect(pages.count == 1, "\(listening.shown?.key ?? "none open"), card \(listening.shown?.card != nil)")
    await listening.close()
  }

  @Test func printRubricsHasOnePageToPrint() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let work = PrintWork(classId: try #require(desk.classId), assessmentId: Door.AssessmentId(rawValue: "sci8a1"))
    let model = PrintRubricsModel(work, desk)
    let pages = try await seen {
      await model.read()
    } _: {
      model.paper
    }
    #expect(pages.count == 1)
    model.close()
  }
}
