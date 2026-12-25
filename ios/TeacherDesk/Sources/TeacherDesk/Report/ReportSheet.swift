import SwiftUI
import TeacherKit

/// Report a Problem: what happened, in the teacher's words, and what goes with it. The words and the rules are the web's
/// (features/report/model/).
struct ReportSheet: View {
  var copy: @MainActor (String) -> Bool = Clipboard.put
  @Environment(Desk.self) private var desk
  @Environment(\.dismiss) private var dismiss
  @State private var shown: Rules.ReportTyped?
  @State private var isSending = false
  @State private var copied = ""
  /// What came of sending it.
  @State private var outcome: String?
  @FocusState private var isWriting: Bool

  private typealias Labels = Rules.ReportLabels
  private var typed: String { desk.reportTyped }
  private var attached: Rules.Attached { Rules.Attached(about: desk.place) }

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      Text(Labels.title).font(.system(size: Look.textXl, weight: .bold)).accessibilityAddTraits(.isHeader)
      if let outcome { Text(outcome) } else { writing }
      HStack {
        if desk.isDemo { Text(Labels.demo).foregroundStyle(Look.text2) }
        Spacer()
        if outcome == nil {
          Button(Shared.cancel, role: .cancel) { dismiss() }.keyboardShortcut(.cancelAction)
        }
        // Return is a new line in the box, so there ⌘Return is what sends.
        main.buttonStyle(.borderedProminent)
          .keyboardShortcut(outcome == nil ? KeyboardShortcut(.return) : .defaultAction)
      }
      .padding(.top, Look.space3)
    }
    .padding(Look.space5)
    .frame(width: 480)
    .spoken(outcome)
  }

  @ViewBuilder private var writing: some View {
    Text(Labels.describe).fontWeight(.semibold).accessibilityHidden(true)
    TextEditor(text: Bindable(desk).reportTyped)
      .font(.body)
      .scrollContentBackground(.hidden)
      .padding(Look.space2)
      .frame(height: 130)
      .background(Look.surface, in: .rect(cornerRadius: Look.radiusSm))
      .overlay {
        RoundedRectangle(cornerRadius: Look.radiusSm)
          .strokeBorder(isWriting ? Look.active : Look.border, lineWidth: isWriting ? 2 : 1)
      }
      .disabled(isSending)
      .focused($isWriting)
      .accessibilityLabel(Labels.describe)
      .accessibilityHint(Labels.noNames)
      .onAppear { isWriting = true }
      .task(id: [typed, attached.page]) {
        let asked = typed
        // An answer about what was there before would take back what has been typed since.
        guard let now = try? await desk.door.rules.reportTyped(asked, attached: attached), asked == typed
        else { return }
        shown = now
        if now.typed != typed { desk.reportTyped = now.typed }
      }
    Group {
      Text(Labels.noNames)
      Text(shown?.attached ?? "")
    }
    .foregroundStyle(Look.text2)
  }

  @ViewBuilder private var main: some View {
    if outcome != nil {
      Button(Labels.done) { dismiss() }
    } else if desk.isDemo {
      Button(copied == shown?.whole ? Labels.copied : Labels.copy) {
        if let whole = shown?.whole, copy(whole) { copied = whole }
      }
    } else {
      Button(isSending ? Labels.sending : Labels.send) { Task { await send() } }
        .disabled(isSending || shown?.canSend != true)
    }
  }

  private func send() async {
    isSending = true
    outcome = try? await desk.door.rules.report(typed, attached: attached)
    isSending = false
    if outcome != nil { desk.reportTyped = "" }
  }
}

extension Rules.Attached {
  /// The page, this copy of FullVision and the macOS version. Never a student's name, or this Mac's.
  init(about place: Place, app: [String: Any]? = Bundle.main.infoDictionary) {
    let page =
      switch place {
      case .page(let page): page.name
      case .student: "Student"
      case .classSettings: Rules.ClassSettingsLabels.classSettings
      case .starters: Rules.ObservationsLabels.myStarters
      case .addWork: Rules.DashboardLabels.addWork
      case .quiz: Rules.QuizzesLabels.quiz
      }
    let release = [app?["CFBundleShortVersionString"], app?["CFBundleVersion"].map { "(\($0))" }]
    let system = ProcessInfo.processInfo.operatingSystemVersion
    self.init(
      page: page, version: release.compactMap { $0 as? String }.joined(separator: " "),
      browser: "macOS \(system.majorVersion).\(system.minorVersion)")
  }
}

/// Opens it, from the account menu and the Help menu.
struct ReportAProblem: View {
  let desk: Desk

  var body: some View { Button("\(Rules.ReportLabels.title)…") { desk.isReporting = true } }
}
