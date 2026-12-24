import AppKit
import Observation
import TeacherKit

/// The pictures of a student's pages, small and whole. Those seen are kept a while, so another tab and back asks for
/// nothing again (features/student/web/usePicture.ts).
@MainActor @Observable
final class StudentPictures {
  typealias Page = StudentWork.Page

  private(set) var pictures: [Page: StudentWork.Picture] = [:]
  /// The longest unseen first.
  @ObservationIgnored private var held: [Page] = []
  @ObservationIgnored private var onScreen: Set<Page> = []
  private let door: Door

  private static let kept = 60

  init(_ door: Door) { self.door = door }

  func picture(_ page: Page) -> StudentWork.Picture { pictures[page] ?? .opening }

  func show(_ page: Page) {
    onScreen.insert(page)
    ask(page)
  }

  func hide(_ page: Page) { onScreen.remove(page) }

  /// Asks for one, so it is here sooner. One that didn't come is asked for again.
  func ask(_ page: Page) {
    held.removeAll { $0 == page }
    held.append(page)
    if let had = pictures[page] { guard case .failed = had else { return } }
    pictures[page] = .opening
    Task {
      pictures[page] = await fetch(page).map(StudentWork.Picture.here) ?? .failed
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
}
