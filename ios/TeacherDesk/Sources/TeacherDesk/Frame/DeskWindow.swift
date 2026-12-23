import SwiftUI
import TeacherKit

/// The app's window: signing in, opening, open, or not able to open.
public struct DeskWindow: View {
  /// Room for the student list and every item of the top bar.
  nonisolated static let narrowest: CGFloat = 800

  @Environment(\.scenePhase) private var scenePhase
  private let desk: Desk

  public init(desk: Desk) { self.desk = desk }

  public var body: some View {
    Group {
      switch desk.phase {
      case .signIn: SignInPage(steps: desk.steps)
      case .opening: ProgressView("Opening your gradebook…")
      case .open: Frame(isListOpen: desk.isListOpen)
      case .failed: DidNotOpen()
      }
    }
    .frame(minWidth: Self.narrowest, minHeight: 600)
    .modifier(AccountQuestions())
    .modifier(IconRefused())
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
      Button(desk.isDemo ? "Leave Demo Mode" : "Sign Out") { Task { await desk.leave() } }.disabled(desk.isLeaving)
    }
  }
}

/// What signing in or out has to ask.
private struct AccountQuestions: ViewModifier {
  @Environment(Desk.self) private var desk

  func body(content: Content) -> some View {
    @Bindable var desk = desk
    let isRestoring = Binding {
      desk.restoring != nil
    } set: { _ in
      // Only an answer closes it.
    }
    let isLeaving = Binding {
      desk.leaving != nil
    } set: {
      if !$0 { desk.leaving = nil }
    }
    content
      .alert("Restore Account", isPresented: isRestoring, presenting: desk.restoring) { _ in
        Button("Restore") { Task { await desk.answerRestore(true) } }
        Button("Continue Deletion", role: .destructive) { Task { await desk.answerRestore(false) } }
      } message: {
        Text("Your account is scheduled for deletion on \($0). Restore it now?")
      }
      .alert(
        desk.leaving?.isDemo == true ? "Unsent Changes" : "Unsaved Changes", isPresented: isLeaving,
        presenting: desk.leaving
      ) { leaving in
        Button(leaving.isDemo ? "Leave Demo Mode" : "Sign Out Anyway", role: .destructive) {
          Task { await desk.leave(for: leaving.card, losingNotes: true, isForced: leaving.isAll) }
        }
        Button("Cancel", role: .cancel) {}
      } message: {
        Text($0.lost)
      }
  }
}

/// What is round every page: the top bar and the student list.
struct Frame: View {
  @Environment(Desk.self) private var desk
  @State private var columns: NavigationSplitViewVisibility
  @State private var isNarrow = false

  init(isListOpen: Bool) { _columns = State(initialValue: isListOpen ? .all : .detailOnly) }

  var body: some View {
    NavigationSplitView(columnVisibility: $columns) {
      Sidebar().navigationSplitViewColumnWidth(min: 200, ideal: 240, max: 320)
    } detail: {
      PageShown()
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Look.bgSecondary)
        .disabled(desk.isLocked || desk.isLeaving)
        .toolbar { TopBar(desk: desk, isNarrow: isNarrow) }
    }
    .toolbar(removing: .title)
    .overlay(alignment: .bottom) { MakingLine() }
    .overlay(alignment: .bottomTrailing) { UpdatedCard() }
    .sheet(isPresented: Bindable(desk).isReporting) {
      if desk.phase == .open { desk.reportTyped = "" }  // Closed by the teacher, not by the session ending.
    } content: {
      ReportSheet()
    }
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
    .onChange(of: columns) { _, now in
      Task { await desk.keepList(open: now != .detailOnly) }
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
      case .page(.dashboard):
        DashboardPage(desk: desk, classId: classId).id(classId).navigationTitle("FullVision — \(Page.dashboard.name)")
      case .page(.gradebook):
        GradebookPage(desk: desk).id(classId).navigationTitle("FullVision — \(Page.gradebook.name)")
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
      NoClasses()
    }
  }
}

/// Every page, for a teacher with no classes.
private struct NoClasses: View {
  @Environment(Desk.self) private var desk
  @State private var isAskingDemo = false

  var body: some View {
    ContentUnavailableView {
      Text("No Classes Yet")
    } description: {
      Text("Make your first class in today’s FullVision, then open this app again.")
    } actions: {
      Link("Open Today’s FullVision", destination: Today.at("/dashboard"))
      Button("Open Demo Mode…") { isAskingDemo = true }
    }
    .safeAreaInset(edge: .top, spacing: 0) { OfflineLine() }
    .alert("Open Demo Mode", isPresented: $isAskingDemo) {
      Button("Open Demo Mode") {
        Task {
          await desk.leave()
          // Not while signing out still has something to ask.
          await desk.startDemo()
        }
      }
      Button("Cancel", role: .cancel) {}
    } message: {
      Text(
        """
        Demo Mode opens a sample Science 8 class and signs you out on this Mac. Classes saved to your account are not \
        changed. To return to your account, choose Sign Out in the account menu, then sign in.
        """)
    }
  }
}
