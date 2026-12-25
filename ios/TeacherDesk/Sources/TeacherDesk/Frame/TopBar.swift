import SwiftUI
import TeacherKit

/// Demo Mode, the pages, the sync dot, Help and the account.
struct TopBar: ToolbarContent {
  let desk: Desk
  let isNarrow: Bool

  /// The Dashboard's is as it was, with the rest of that page (`macLook`).
  private var keepsMacLook: Bool { desk.classId != nil && desk.place == .page(.dashboard) }

  var body: some ToolbarContent {
    let ground = keepsMacLook ? Visibility.automatic : .hidden
    if desk.isDemo {
      ToolbarItem(placement: .navigation) { DemoMenu() }.sharedBackgroundVisibility(.hidden)
    }
    ToolbarItem(placement: .principal) { PageSwitcher(isNarrow: isNarrow, keepsMacLook: keepsMacLook) }
      .sharedBackgroundVisibility(ground)
    ToolbarItem(placement: .primaryAction) { SyncDot() }.sharedBackgroundVisibility(.hidden)
    ToolbarItem(placement: .primaryAction) {
      HelpLink(keepsMacLook: keepsMacLook)
    }
    .sharedBackgroundVisibility(ground)
    ToolbarItem(placement: .primaryAction) {
      Menu {
        Section(desk.teacherName ?? "Demo Mode") {
          SettingsLink { Text("Settings…") }
          ReportAProblem(desk: desk)
          DownloadAllMyData()
          IconCountSwitch(desk: desk)
          if desk.isDemo { ResetDemo() }
          Button("Sign Out", role: .destructive) { Task { await desk.leave() } }
        }
      } label: {
        Label("Account", systemImage: "person")
      }
      .disabled(desk.isLeaving)
    }
  }
}

/// The six pages side by side, or a menu of them in a window without the room.
struct PageSwitcher: View {
  /// The width of window that has room for them side by side, with the student list open.
  nonisolated static let room: CGFloat = 1200

  @Environment(Desk.self) private var desk
  let isNarrow: Bool
  var keepsMacLook = false

  /// None is chosen while a student is open.
  private var page: Binding<Page?> {
    Binding {
      if case .page(let page) = desk.place { page } else { nil }
    } set: { chosen in
      if let chosen { desk.place = .page(chosen) }
    }
  }

  var body: some View {
    let choices = ForEach(Page.allCases) { Text($0.name).tag(Optional($0)) }
    Group {
      if isNarrow {
        Picker("Page", selection: page) { choices }.pickerStyle(.menu)
      } else if keepsMacLook {
        Picker("Page", selection: page) { choices }.pickerStyle(.segmented)
      } else {
        Segments("Page", selection: page) { choices }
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

private struct HelpLink: View {
  let keepsMacLook: Bool

  var body: some View {
    Group {
      if keepsMacLook {
        // The toolbar puts a link's words right against its rounded ends. The space there takes a click too.
        Link(destination: Today.help) { words.padding(.horizontal, Look.space2).contentShape(.rect) }
      } else {
        Link(destination: Today.help) { words }.buttonStyle(.outline)
      }
    }
    .labelStyle(.titleAndIcon)
  }

  private var words: some View { Label("Help", systemImage: "questionmark.circle") }
}

private struct DemoMenu: View {
  var body: some View {
    Menu {
      DemoChoices()
    } label: {
      HStack(spacing: 6) {
        Text("Demo Mode")
        Image(systemName: "chevron.down").imageScale(.small)
      }
      .font(.system(size: Look.textBase, weight: .semibold))
      .foregroundStyle(Look.demoPillText)
    }
    .menuStyle(.button)
    .buttonStyle(.plain)
    .padding(.horizontal, Look.space3)
    .frame(height: 30)
    .background(Look.demoPillBg, in: .capsule)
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
