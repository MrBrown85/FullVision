import SwiftUI
import TeacherKit

/// Demo Mode, the pages, the sync dot, Help and the account.
struct TopBar: ToolbarContent {
  let desk: Desk
  let isNarrow: Bool

  var body: some ToolbarContent {
    if desk.isDemo {
      ToolbarItem(placement: .navigation) { DemoMenu() }.sharedBackgroundVisibility(.hidden)
    }
    ToolbarItem(placement: .principal) { PageSwitcher(isNarrow: isNarrow) }.sharedBackgroundVisibility(.hidden)
    ToolbarItem(placement: .primaryAction) { SyncDot() }.sharedBackgroundVisibility(.hidden)
    ToolbarItem(placement: .primaryAction) {
      Link(destination: Today.help) { Label("Help", systemImage: "questionmark.circle") }
        .labelStyle(.titleAndIcon)
        .buttonStyle(.outline)
        .controlSize(.regular)  // The toolbar's own is larger than the tabs.
    }
    .sharedBackgroundVisibility(.hidden)
    ToolbarItem(placement: .primaryAction) {
      HouseMenu {
        Section(desk.teacherName ?? "Demo Mode") {
          SettingsLink { Text("Settings…") }
          ReportAProblem(desk: desk)
          DownloadAllMyData()
          IconCountSwitch(desk: desk)
          if desk.isDemo { ResetDemo() }
          Button("Sign Out", role: .destructive) { Task { await desk.leave() } }
        }
      } label: {
        HStack(spacing: 5) {
          Image(systemName: "person")
          if let name = desk.teacherName, !name.isEmpty { Text(name).frame(maxWidth: 140).fixedSize() }
        }
      }
      .redLines("Reset Demo Data…", "Sign Out")
      .menuIndicator(.hidden)
      .fixedSize()
      .controlSize(.regular)
      .accessibilityLabel("Account")
      .disabled(desk.isLeaving)
    }
    .sharedBackgroundVisibility(.hidden)
  }
}

/// The six pages side by side, or a menu of them in a window without the room.
struct PageSwitcher: View {
  /// The width of window that has room for them side by side, with the student list open.
  nonisolated static let room: CGFloat = 1200

  @Environment(Desk.self) private var desk
  let isNarrow: Bool

  /// None is chosen while a student is open. The assessment form and a quiz are work on Assignments, and the form asks
  /// before it is left.
  private var page: Binding<Page?> {
    Binding {
      if desk.making != nil { return .assignments }
      return switch desk.place {
      case .page(let page): page
      case .quiz: .assignments
      default: nil
      }
    } set: { chosen in
      guard let chosen else { return }
      if let form = desk.making { form.leave(to: .page(chosen)) } else { desk.place = .page(chosen) }
    }
  }

  /// The tab that is lit: a student and Class Settings are under the Dashboard, as on the web (app/pages.ts, LIGHTS).
  private var lit: Binding<Page?> {
    Binding {
      switch desk.place {
      case .student where desk.making == nil, .classSettings where desk.making == nil: .dashboard
      case .addWork where desk.making == nil: .assignments
      case .starters where desk.making == nil: .observations
      default: page.wrappedValue
      }
    } set: {
      page.wrappedValue = $0
    }
  }

  /// What the menu says on a page that is none of the six.
  private var elsewhere: String {
    switch desk.place {
    case .student: Rules.GradebookLabels.student
    case .classSettings: Rules.ClassSettingsLabels.classSettings
    case .starters: Page.observations.name
    default: Page.assignments.name
    }
  }

  var body: some View {
    let pages = ForEach(Page.allCases) { Text($0.name).tag(Optional($0)) }
    Group {
      if isNarrow {
        HousePicker("Page", selection: page) {
          if page.wrappedValue == nil { Text(elsewhere).tag(Page?.none) }
          pages
        }
      } else {
        Segments("Page", selection: lit) { pages }
      }
    }
    .labelsHidden()
    .fixedSize()
  }
}

/// Where the saves are. A click tries again when there is a problem, or says what is. Nothing else ever says a save failed.
private struct SyncDot: View {
  @Environment(Desk.self) private var desk
  @Environment(\.accessibilityReduceMotion) private var isStill

  var body: some View {
    if let saving = desk.dot {
      let words = desk.isTooOld ? UpdatedCard.said : saving.words
      Button {
        if desk.isTooOld { desk.isUpdatePutAway = false } else { desk.trySavingAgain() }
      } label: {
        Circle()
          .fill(colour(saving.state))
          .animation(Look.easeOut(0.3), value: saving.state)
          .frame(width: 8, height: 8)
          .phaseAnimator(saving.state == .saving && !isStill ? [1, 0.4] : [1]) { dot, strength in
            dot.opacity(strength)
          } animation: { _ in
            .easeInOut(duration: 0.5)
          }
          .padding(Look.space2)
          .contentShape(.circle)
      }
      .buttonStyle(.bare)
      .allowsHitTesting(saving.state == .problem)
      .help(words)
      .accessibilityLabel(words)
    }
  }

  private func colour(_ state: Door.Saving.State) -> Color {
    switch state {
    case .saved: Look.score3
    case .saving: Look.score2
    case .problem: Look.score1
    }
  }
}

private struct DemoMenu: View {
  var body: some View {
    HouseMenu {
      DemoChoices()
    } label: {
      HStack(spacing: 6) {
        Text("Demo Mode")
        Image(systemName: "chevron.down").imageScale(.small)
      }
      .font(.system(size: Look.textBase, weight: .semibold))
      .foregroundStyle(Look.demoPillText)
      .padding(.horizontal, Look.space3)
      .frame(height: 30)
      .background(Look.demoPillBg, in: .capsule)
    }
    .redLines("Reset Demo Data…")
    .menuKind(.bare)
    .menuIndicator(.hidden)
    .fixedSize()
  }
}

/// What the Demo Mode button's menu holds.
struct DemoChoices: View {
  @Environment(Desk.self) private var desk

  var body: some View {
    Section("A sample Science 8 class. Nothing is saved to an account.") {
      Button("Create an Account") { Task { await desk.leave(for: .signUp) } }
      Button("Sign In") { Task { await desk.leave() } }
    }
    Divider()
    ResetDemo()
  }
}

/// Reset Demo Data, which asks first.
struct ResetDemo: View {
  @Environment(Desk.self) private var desk

  var body: some View { Button("Reset Demo Data…", role: .destructive) { desk.isAskingReset = true } }
}
