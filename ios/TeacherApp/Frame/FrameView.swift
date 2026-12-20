import FullVisionKit
import SwiftUI

/// The frame every screen sits in (teacher-mobile/tab-bar.ts, components.ts): the tabs, and over each the class, the
/// Demo badge, the sync dot and the gear. Each tab's screen is in a folder of its own,
/// filled in its own stage.
struct FrameView: View {
  @Environment(Teacher.self) private var teacher
  @Environment(\.scenePhase) private var scene
  /// The tab on screen. Any screen can open another tab by setting the same key.
  @AppStorage("td-mobile-tab") private var tab = "students"
  @State private var bulletins: Bulletins?

  var body: some View {
    TabView(selection: $tab) {
      Tab("Students", image: "tab-students", value: "students") { page { StudentsView() } }
      Tab("Observe", image: "tab-observe", value: "observe") { page { ObserveView() } }
      Tab("Grade", image: "tab-grade", value: "grade") { page { GradeView() } }
        .badge(teacher.toGrade)
      if teacher.bulletinsOn {
        Tab("Bulletins", image: "tab-bulletins", value: "bulletins") { page { BulletinsView(model: bulletins) } }
      }
    }
    // Scrolling down shrinks the bar to the tab on screen, as the students' app and Apple's own apps do.
    .tabBarMinimizeBehavior(.onScrollDown)
    .modifier(ScreenAccessory(tab: tab, bulletins: bulletins))
    .onAppear { if bulletins == nil { bulletins = Bulletins(teacher: teacher) } }
    .onChange(of: scene) { if scene == .active { Task { await teacher.shown() } } }
  }

  private func page(@ViewBuilder _ screen: () -> some View) -> some View {
    NavigationStack {
      screen()
        .refreshable { await teacher.refresh() }
        .toolbar { TopBar() }
    }
  }
}

/// The class (a menu of the others), the Demo badge, the sync dot and ⋯ for Settings.
struct TopBar: ToolbarContent {
  @Environment(Teacher.self) private var teacher
  @State private var settings = false

  var body: some ToolbarContent {
    ToolbarItem(placement: .topBarLeading) {
      Menu {
        ForEach(teacher.classes) { course in
          Button(course.name, systemImage: course.id == teacher.classID ? "checkmark" : "book.closed") {
            Task { await teacher.switchClass(course.id) }
          }
        }
      } label: {
        HStack(spacing: 4) {
          Text(teacher.className).lineLimit(1).foregroundStyle(Color.ink)
          Image(systemName: "chevron.down").imageScale(.small).foregroundStyle(Color.actionOnTint)
          // Which class, and that it is the sample: one place, beside its name (the design council, Dec 19).
          if teacher.isDemo {
            Text("Demo").font(.footnote.bold()).foregroundStyle(Color.ink).fixedSize()
              .padding(.horizontal, 6).padding(.vertical, 3)
              .background(Color.said, in: .capsule)
              .padding(.leading, 2)
          }
        }
        .font(.headline)
        // Tight: a wider bar makes iOS fold Students' Sort away under a ⋯ on a 402-point phone.
        .padding(.horizontal, 2)
        .frame(minHeight: 44)
      }
      .accessibilityLabel("Choose a Class, \(teacher.className)" + (teacher.isDemo ? ", Demo" : ""))
      .accessibilityShowsLargeContentViewer()
    }
    ToolbarItemGroup(placement: .topBarTrailing) {
      SyncDot()
      Button("Settings", systemImage: "gearshape") { settings = true }
        .sheet(isPresented: $settings) { SettingsView() }
    }
  }
}

/// The sync dot (shared/data.ts, getSyncDotState): the only place a sync problem shows (CLAUDE.md rule 5). A tap on
/// a red one tries again; its words show under it for four seconds.
struct SyncDot: View {
  @Environment(Teacher.self) private var teacher
  @State private var showing = false

  var body: some View {
    Button {
      showing = true
      Task {
        await teacher.tapDot()
        try? await Task.sleep(for: .seconds(4))
        showing = false
      }
    } label: {
      Circle().fill(color).frame(width: 10, height: 10).padding(8)
    }
    .accessibilityLabel("Sync Status, \(teacher.dot.title)")
    .popover(isPresented: $showing) { Text(teacher.dot.title).padding().presentationCompactAdaptation(.popover) }
  }

  private var color: Color {
    switch teacher.dot.status {
    case "error": .missing
    case "syncing": .newDot
    default: Color(hex: 0x2E7D32)
    }
  }
}

/// A screen's main action, as Apple's own apps put it by the tab bar: a glass bar just above it, which moves in beside
/// the tab when the bar shrinks. Observe has New Observation, Bulletins the box to write in. iOS 26.1 and later; on 26.0
/// each screen draws its own.
private struct ScreenAccessory: ViewModifier {
  let tab: String
  let bulletins: Bulletins?
  @State private var writing = false

  private var on: Bool { tab == "observe" || (tab == "bulletins" && bulletins?.feed?.offered == true) }

  func body(content: Content) -> some View {
    if #available(iOS 26.1, *) {
      content
        .tabViewBottomAccessory(isEnabled: on) {
          if tab == "bulletins", let bulletins { BulletinBox(model: bulletins) } else { newObservation }
        }
        .sheet(isPresented: $writing) { NewObservationView(student: nil) }
    } else {
      content
    }
  }

  private var newObservation: some View {
    Button {
      writing = true
    } label: {
      Label("New Observation", systemImage: "square.and.pencil")
        .font(.body.weight(.semibold)).foregroundStyle(Color.action)
        .frame(maxWidth: .infinity, maxHeight: .infinity).contentShape(.rect)
    }
    .buttonStyle(.plain)
  }
}
