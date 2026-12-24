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
    return pages
  }

  @Test func aRecordingHasOnePageToPlayIn() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await page.open("sci8a5") { $0.recording?.parts.isEmpty == false }
    let listening = Listening(page.desk)
    let pages = try await seen {
      await listening.follow(grader.shown)
    } _: {
      listening.sound
    }
    #expect(pages.count == 1)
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
