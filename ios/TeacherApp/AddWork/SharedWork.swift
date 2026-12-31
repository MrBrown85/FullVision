import SwiftUI
import TeacherKit

/// Share into FullVision: the open class's assessments are listed for the share sheet, and files shared onto one open
/// in Add Work when the app next shows. They stay on the shelf until that sheet is closed, so a page is not lost if the
/// app is.
struct SharedWork: ViewModifier {
  @Environment(Teacher.self) private var teacher
  @Environment(\.scenePhase) private var scene
  @State private var open: Opened?
  /// The share on screen, until its sheet has closed.
  @State private var using: String?
  private var shelf: SharedShelf { teacher.shelf }

  struct Opened: Identifiable {
    let id: String, assessment: String
    let files: [Data]
  }

  func body(content: Content) -> some View {
    content
      .task(id: "\(teacher.classID ?? "") \(teacher.version) \(teacher.phase == .open)") { await list() }
      .onChange(of: scene) { if scene == .active { Task { await pickUp() } } }
      .onChange(of: teacher.phase) {
        // Closed by the app and not by the teacher, so it stays on the shelf.
        if teacher.phase == .open { Task { await pickUp() } } else { (using, open) = (nil, nil) }
      }
      .sheet(item: $open) {
        if let using { shelf.drop(using) }
        using = nil
      } content: { shared in
        // The app's light look doesn't reach this sheet's list headers when the phone is in Dark Mode.
        AddWorkView(assessment: shared.assessment, shared: shared.files).preferredColorScheme(.light)
      }
  }

  private func list() async {
    guard teacher.phase == .open, let course = teacher.classID else { return }
    let classId = Door.ClassId(rawValue: teacher.current(course))
    guard let offers = try? await teacher.door.rules.readPhoneOffers(classId) else { return }
    let offered = offers.map { SharedShelf.Assessment(id: $0.id.rawValue, title: $0.title, line: $0.line) }
    shelf.set(
      SharedShelf.Course(
        id: teacher.current(course), name: teacher.className, assessments: offered, teacher: teacher.userID),
      among: teacher.classes.map(\.id))
  }

  private func pickUp() async {
    guard using == nil, let shared = await teacher.openShared(), using == nil else { return }
    using = shared.id
    open = Opened(id: shared.id, assessment: shared.assessment, files: shelf.files(shared))
  }
}

extension Teacher {
  /// The oldest share waiting for one of the classes, once that class is open for it. Nil when it did not open, or the
  /// sign-in ended meanwhile: the share waits.
  func openShared() async -> SharedShelf.Shared? {
    guard phase == .open,
      let shared = shelf.waiting().first(where: { waiting in classes.contains { $0.id == waiting.course } })
    else { return nil }
    let mine = userID
    await switchClass(shared.course)
    return phase == .open && userID == mine && classID == shared.course ? shared : nil
  }
}
