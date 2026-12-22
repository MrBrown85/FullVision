import SwiftUI
import TeacherKit

/// The app's window: opening, open, or not able to open.
public struct DeskWindow: View {
  /// Room for the student list and every item of the top bar.
  nonisolated static let narrowest: CGFloat = 800

  @Environment(\.scenePhase) private var scenePhase
  private let desk: Desk

  public init(desk: Desk) { self.desk = desk }

  public var body: some View {
    Group {
      switch desk.phase {
      case .opening: ProgressView("Opening your gradebook…")
      case .open: Frame()
      case .failed: DidNotOpen()
      }
    }
    .frame(minWidth: Self.narrowest, minHeight: 600)
    .environment(desk)
    .task { await desk.open() }
    .onChange(of: scenePhase) { _, now in
      if now == .active { Task { await desk.shown() } }
    }
  }
}

private struct DidNotOpen: View {
  @Environment(Desk.self) private var desk

  var body: some View {
    ContentUnavailableView {
      Text("FullVision Didn’t Open")
    } description: {
      Text("Check your internet connection, then try again. Nothing you saved is lost.")
    } actions: {
      Button("Try Again") { Task { await desk.open() } }
    }
  }
}

/// What is round every page: the top bar and the student list.
struct Frame: View {
  @Environment(Desk.self) private var desk
  @State private var columns = NavigationSplitViewVisibility.all
  @State private var isNarrow = false

  var body: some View {
    NavigationSplitView(columnVisibility: $columns) {
      Sidebar().navigationSplitViewColumnWidth(min: 200, ideal: 240, max: 320)
    } detail: {
      PageShown()
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Look.bgSecondary)
        .disabled(desk.isLocked)
        .toolbar { TopBar(isNarrow: isNarrow) }
    }
    .toolbar(removing: .title)
    .onGeometryChange(for: Bool.self) {
      $0.size.width < PageSwitcher.room
    } action: {
      isNarrow = $0
    }
    .alert("Reset Demo Data", isPresented: Bindable(desk).isAskingReset) {
      Button("Reset", role: .destructive) { Task { await desk.resetDemo() } }
      Button("Cancel", role: .cancel) {}
    } message: {
      Text("All classes are deleted and the sample Science 8 class is restored. This cannot be undone.")
    }
    // Open or closed is the teacher's own choice, kept with their account.
    .task { columns = (try? await desk.door.readRosterOpen()) == false ? .detailOnly : .all }
    .onChange(of: columns) { _, now in
      Task { try? await desk.door.setRosterOpen(now != .detailOnly) }
    }
  }
}

private struct PageShown: View {
  @Environment(Desk.self) private var desk
  @State private var student: Door.Student?

  var body: some View {
    if let classId = desk.classId {
      let course = URLQueryItem(name: "course", value: classId.rawValue)
      switch desk.place {
      case .page(let page):
        NotBuilt(name: page.name, url: Today.at(page.path, [course]))
          .navigationTitle("FullVision — \(page.name)")
      case .student(let id):
        NotBuilt(
          name: student?.name ?? "", url: Today.at("/student", [URLQueryItem(name: "id", value: id.rawValue), course])
        )
        .navigationTitle("FullVision — \(student?.name ?? "")")
        .task(id: [id.rawValue, "\(desk.version)"]) {
          student = try? await desk.door.readRoster(classId).first { $0.id == id }
        }
      }
    } else {
      ContentUnavailableView {
        Text("No Classes Yet")
      } description: {
        Text("Make your first class in today’s FullVision, then open this app again.")
      } actions: {
        Link("Open Today’s FullVision", destination: Today.at("/dashboard"))
      }
    }
  }
}
