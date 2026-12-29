import SwiftUI
import TeacherKit

private typealias Labels = Rules.ClassSettingsLabels

/// "Dashboard › Class Settings": the way back, and where this is (ui/Breadcrumb.tsx, app/ClassSettingsPage.module.css).
struct SettingsPath: View {
  let here: String
  /// Whose it is, when the page itself doesn't say: a step's class.
  var whose = ""
  @Environment(Desk.self) private var desk

  var body: some View {
    HStack(spacing: Look.space2) {
      WordLink(Page.dashboard.name) { desk.place = .page(.dashboard) }
      Text("›").accessibilityHidden(true)
      // The form this was opened from, which goes on where it was.
      if let left = desk.leftForm {
        WordLink(left.form.formName) { desk.place = left.over }
        Text("›").accessibilityHidden(true)
      }
      Text(here)
      if !whose.isEmpty { Text(whose) }
      Spacer(minLength: 0)
    }
    .lineLimit(1)
    .font(.system(size: Look.textBase, weight: .semibold))
    .foregroundStyle(Look.text)
    .padding(.horizontal, Look.space5)
    .frame(minHeight: 52)
    .background(Look.surface)
    .overlay(alignment: .bottom) { Look.dividerSubtle.frame(height: 1) }
    .accessibilityElement(children: .contain)
    .accessibilityLabel("Breadcrumb")
  }
}

/// Words that go somewhere, underlined under the pointer.
struct WordLink: View {
  let words: String
  let press: () -> Void
  @State private var isOver = false

  init(_ words: String, press: @escaping () -> Void) { (self.words, self.press) = (words, press) }

  var body: some View {
    Button(action: press) { Text(words).underline(isOver) }
      .buttonStyle(.bare)
      .foregroundStyle(Look.link)
      .pointerStyle(.link)
      .onHover { isOver = $0 }
  }
}

/// The page's seven tabs: words on a line, the open one in blue with the line under it (ClassSettings.module.css).
/// ← and → open them, round the ends.
struct SettingsTabs: View {
  let tabs: [Rules.ClassTab]
  let chosen: String
  let choose: (String) -> Void
  @FocusState private var isIn: Bool
  /// The tab just pressed, until its page is drawn.
  @State private var pressed: String?

  private var lit: String { pressed ?? chosen }

  var body: some View {
    Wrapping(across: Look.space1, down: 0) {
      ForEach(tabs) { tab in
        SettingsTab(name: tab.name, isOn: tab.id == lit, hasKeyboard: isIn && tab.id == lit) { press(tab.id) }
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(alignment: .bottom) { Look.border.frame(height: 1) }
    .focusable()
    .focusEffectDisabled()
    .focused($isIn)
    .onKeyPress(.leftArrow) { step(-1) }
    .onKeyPress(.rightArrow) { step(1) }
    .accessibilityElement(children: .contain)
    .accessibilityAddTraits(.isTabBar)
    .accessibilityLabel(Labels.classSettings)
    // The line is on screen by the time the task runs. Drawn with the page, it waited for all of it.
    .onChange(of: pressed) { _, now in
      guard let now else { return }
      Task {
        guard pressed == now else { return }
        choose(now)
        pressed = nil
      }
    }
  }

  private func press(_ tab: String) { if tab == lit { choose(tab) } else { pressed = tab } }

  private func step(_ by: Int) -> KeyPress.Result {
    guard let at = tabs.firstIndex(where: { $0.id == lit }) else { return .ignored }
    press(tabs[(at + by + tabs.count) % tabs.count].id)
    return .handled
  }
}

private struct SettingsTab: View {
  let name: String
  let isOn: Bool
  let hasKeyboard: Bool
  let press: () -> Void
  @State private var isOver = false

  var body: some View {
    Button(action: press) {
      Text(name)
        .font(.system(size: Look.textBase, weight: .medium))
        .foregroundStyle(isOn ? Look.link : isOver ? Look.text : Look.text2)
        .fixedSize()
        .padding(.horizontal, Look.space3)
        .padding(.vertical, Look.space2)
        .overlay(alignment: .bottom) { (isOn ? Look.link : .clear).frame(height: 2) }
        .overlay {
          if hasKeyboard { RoundedRectangle(cornerRadius: Look.radiusSm).strokeBorder(Look.active, lineWidth: 2) }
        }
        .contentShape(.rect)
    }
    .buttonStyle(.bare)
    .onHover { isOver = $0 }
    .accessibilityAddTraits(isOn ? .isSelected : [])
  }
}
