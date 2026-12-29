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
    .modifier(AsksTyped(desk: desk))
    .modifier(IconRefused())
    .modifier(Showing())
    .progressViewStyle(LateSpinner())
    .deskLook()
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

/// The whole window while the work kept on this Mac can't be opened.
public struct StoreShut: View {
  private let tryAgain: () -> Void

  public init(tryAgain: @escaping () -> Void) { self.tryAgain = tryAgain }

  public var body: some View {
    ContentUnavailableView {
      Text("FullVision couldn’t open its saved work on this Mac.")
    } description: {
      Text("Free up some disk space, then try again.")
    } actions: {
      Button("Try Again", action: tryAgain)
      Button("Quit") { NSApp.terminate(nil) }
    }
    .frame(minWidth: DeskWindow.narrowest, minHeight: 600)
    .deskLook()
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
      .asks("Restore Account", isPresented: isRestoring, presenting: desk.restoring) { _ in
        Button("Restore") { Task { await desk.answerRestore(true) } }
        Button("Continue Deletion", role: .destructive) { Task { await desk.answerRestore(false) } }
      } message: {
        Text("Your account is scheduled for deletion on \($0). Restore it now?")
      }
      .asks(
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
  /// While a page has the whole window, unless the teacher brings the list back.
  @State private var away = NavigationSplitViewVisibility.detailOnly
  @State private var isNarrow = false

  init(isListOpen: Bool) { _columns = State(initialValue: isListOpen ? .all : .detailOnly) }

  var body: some View {
    NavigationSplitView(columnVisibility: shownColumns) {
      Group {
        if case .classSettings(let classId, let tab) = desk.place, desk.classId != nil {
          ClassSettingsList(classId: classId, tab: tab)
        } else {
          Sidebar()
        }
      }
      .scrollContentBackground(.hidden)
      .background { Look.surface.ignoresSafeArea() }
      .overlay(alignment: .trailing) { Look.dividerSubtle.frame(width: 1).ignoresSafeArea() }
      .deskLook()
      .toolbar(removing: desk.place.hasNoList ? .sidebarToggle : nil)
      // Last: anything put on after it takes the list's width away, on every page.
      .navigationSplitViewColumnWidth(min: 200, ideal: 240, max: 320)
    } detail: {
      FillsColumn {
        ZStack {
          // It waits under the form, as it was left.
          PageShown().opacity(desk.making == nil ? 1 : 0).disabled(desk.making != nil)
            .accessibilityHidden(desk.making != nil)
          if let form = desk.making { NewAssessmentPage(model: form).id(form.id) }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
      }
      .deskLook()
      .background(ground)
      .disabled(desk.isWaiting)
      .toolbar { TopBar(desk: desk, isNarrow: isNarrow) }
    }
    .toolbar(removing: .title)
    // Outside this the house's buttons reach the top bar, inside the ones the system draws there.
    .systemLook()
    .overlay(alignment: .bottom) { MakingLine() }
    .overlay(alignment: .bottomTrailing) { UpdatedCard() }
    .box(isPresented: Bindable(desk).isReporting) {
      if desk.phase == .open { desk.reportTyped = "" }  // Closed by the teacher, not by the session ending.
    } content: {
      ReportSheet()
    }
    .modifier(NotesOverWindow())
    .talks(desk.saved.talking)
    .overlay(alignment: .bottom) { SavedMessage() }
    .onGeometryChange(for: Bool.self) {
      $0.size.width < PageSwitcher.room
    } action: {
      isNarrow = $0
    }
    .asks("Reset Demo Data", isPresented: Bindable(desk).isAskingReset) {
      Button("Reset", role: .destructive) { Task { await desk.resetDemo() } }
      Button("Cancel", role: .cancel) {}
    } message: {
      Text("All classes are deleted and the sample Science 8 class is restored. This cannot be undone.")
    }
    .onChange(of: columns) { _, now in Task { await desk.keepList(open: now != .detailOnly) } }
    .onChange(of: hasNoList) { away = .detailOnly }
  }

  /// Away while a page has the whole window, in the same frame as the page comes, and then as the teacher had it.
  private var shownColumns: Binding<NavigationSplitViewVisibility> {
    Binding {
      hasNoList ? away : columns
    } set: {
      if hasNoList { away = $0 } else { columns = $0 }
    }
  }

  /// A page, or the assessment form, has the whole window. The Gradebook has every name in its own first column, as on the
  /// web.
  private var hasNoList: Bool { desk.isListAway || desk.making != nil || desk.place == .page(.gradebook) }

  /// Behind the page, and behind its loading. The Dashboard keeps its own, as it does the rest of its look (`macLook`).
  private var ground: Color {
    desk.classId != nil && desk.making == nil && desk.place == .page(.dashboard) ? Look.bgSecondary : Look.bg
  }
}

private struct PageShown: View {
  @Environment(Desk.self) private var desk

  var body: some View {
    if let classId = desk.classId {
      switch desk.place {
      case .page(let page):
        shown(page, classId).id(PageKey(classId: classId, visit: page == .assignments ? desk.workVisit : 0))
          .navigationTitle("FullVision — \(page.name)")
      case .student(let id):
        StudentPage(desk: desk, classId: classId, studentId: id).id(classId)
      case .classSettings(let id, let tab):
        ClassSettingsPage(desk: desk, classId: id, tab: tab).id(id)
          .navigationTitle("FullVision — \(Rules.ClassSettingsLabels.classSettings)")
      case .starters:
        MyStarters(desk: desk, classId: classId).id(classId)
          .navigationTitle("FullVision — \(Rules.ObservationsLabels.myStarters)")
      case .addWork(let assessmentId):
        AddWorkPage(assessmentId: assessmentId)
          .navigationTitle("FullVision — \(Rules.DashboardLabels.addWork)")
      case .quiz(let link):
        QuizPage(desk: desk, link: link).id(link).navigationTitle("FullVision — \(Rules.QuizzesLabels.quiz)")
      }
    } else if case .classSettings(_, tab: ClassSettingsList.new) = desk.place {
      NewClassPage(desk: desk).navigationTitle("FullVision — \(Rules.ClassSettingsLabels.newClassName)")
    } else {
      NoClasses()
    }
  }

  @ViewBuilder private func shown(_ page: Page, _ classId: Door.ClassId) -> some View {
    switch page {
    case .dashboard: DashboardPage(desk: desk, classId: classId)
    case .assignments: AssignmentsPage(desk: desk, classId: classId)
    case .bulletins: BulletinsPage(desk: desk, classId: classId)
    case .observations: ObservationsPage(desk: desk, classId: classId)
    case .gradebook: GradebookPage(desk: desk)
    case .reporting: ReportingPage(desk: desk, classId: classId)
    }
  }
}

/// Another class, or another link to the page on screen, starts it afresh.
private struct PageKey: Hashable {
  let classId: Door.ClassId
  let visit: Int
}

/// Every page, for a teacher with no classes.
private struct NoClasses: View {
  @Environment(Desk.self) private var desk
  @State private var isAskingDemo = false

  var body: some View {
    ContentUnavailableView {
      Text("No Classes Yet")
    } description: {
      Text("Build a class from BC curriculum courses, then add students.")
    } actions: {
      Button("Create a Class") { desk.place = .classSettings(Door.ClassId(rawValue: ""), tab: ClassSettingsList.new) }
        .buttonStyle(.main)
      if !desk.isDemo {
        Text("Or look around a sample Science 8 class with 27 students. Nothing is saved to your account.")
        Button("Open Demo Mode…") { isAskingDemo = true }
      }
      Link("Getting Started Guide", destination: Today.at("/help/create-a-class"))
    }
    .safeAreaInset(edge: .top, spacing: 0) { OfflineLine() }
    .asks("Open Demo Mode", isPresented: $isAskingDemo) {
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
