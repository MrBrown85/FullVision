import SwiftUI
import TeacherKit

private typealias Labels = Rules.PrintReportsLabels
typealias PrintWords = Rules.PrintReportsWordsLabels

/// Reporting's second tab: the class's reports as they will print, with the panel of parts beside them
/// (features/print-reports/web/PrintReports.tsx).
struct PrintTab: View {
  let desk: Desk
  let classId: Door.ClassId
  let reports: [Door.Report]
  let report: Double
  /// Opens a student's comment in Write Comments.
  let write: (Door.StudentId) -> Void
  @State private var model: PrintReportsModel
  @State private var isNarrow = false
  @Environment(\.printPanel) private var printPanel

  init(
    desk: Desk, classId: Door.ClassId, reports: [Door.Report], report: Double, write: @escaping (Door.StudentId) -> Void
  ) {
    (self.desk, self.classId, self.reports, self.report, self.write) = (desk, classId, reports, report, write)
    _model = State(initialValue: PrintReportsModel(desk, classId, report: report))
  }

  var body: some View {
    VStack(spacing: 0) {
      ReportingBar(desk: desk) {
        PrintTools(model: model, reports: reports, report: report, isNarrow: isNarrow) { print() }
      }
      HStack(spacing: 0) {
        if !isNarrow { panel }
        // On a narrow window it opens over the pages.
        canvas.overlay(alignment: .leading) {
          if isNarrow, model.isPanelOpen { panel.shadow(radius: 12).onExitCommand { model.isPanelOpen = false } }
        }
      }
    }
    .onGeometryChange(for: Bool.self) {
      $0.size.width <= 900
    } action: {
      isNarrow = $0
    }
    .task { await model.open() }
    .task(id: desk.version) { await model.refresh() }
    .onChange(of: report) { _, now in Task { await model.show(report: now) } }
    .onChange(of: model.isHidden) { _, isHidden in desk.isListAway = isHidden }
    .onDisappear {
      desk.isListAway = false
      model.close()
    }
    .modifier(PrintOver(model: model, write: write, print: print))
    .focusedSceneValue(model)
    .modifier(HearsUndo())
    .modifier(TakesUndo(last: model.state?.told?.key) { model.undoLast() })
    .spoken(model.state?.said)
  }

  @ViewBuilder private var panel: some View {
    if !model.isHidden, let state = model.state {
      PartsPanel(panel: state.panel, model: model).frame(width: 300)
      Divider()
    }
  }

  private func print() { Task { await model.print(in: printPanel) } }

  private var canvas: some View {
    VStack(spacing: 0) {
      if let state = model.state { CanvasHead(state: state, model: model, isNarrow: isNarrow) }
      ZStack {
        CanvasShown(canvas: model.canvas)
          .opacity(isCovered ? 0 : 1)
          .accessibilityHidden(isCovered)
        if model.hasFailed {
          NothingToShow(title: Shared.classFailed, hint: Shared.classFailedWhy) { Task { await model.open() } }
        } else if let state = model.state {
          // Every other empty page says so itself, and a form's words can be changed over it.
          if isCovered, let empty = state.empty {
            NothingToShow(title: empty.title, hint: empty.hint) { Task { try? await desk.door.trySavingAgain() } }
          }
        } else {
          ProgressView()
        }
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
  }

  private var isCovered: Bool { model.copyId.isEmpty && model.state?.empty?.canTryAgain == true }
}

/// What stands in Reporting's bar on this tab: whose reports, which report, and Print.
private struct PrintTools: View {
  let model: PrintReportsModel
  let reports: [Door.Report]
  let report: Double
  let isNarrow: Bool
  let print: () -> Void
  @FocusState private var isOnParts: Bool

  var body: some View {
    ViewThatFits(in: .horizontal) {
      HStack(spacing: Look.space2) {
        chosen
        Spacer(minLength: 0)
        buttons
      }
      VStack(alignment: .leading, spacing: Look.space2) {
        HStack(spacing: Look.space2) { chosen }
        HStack(spacing: Look.space2) { buttons }
      }
    }
    // Escape has closed the panel.
    .onChange(of: model.isPanelOpen) { _, isOpen in if !isOpen { isOnParts = true } }
  }

  @ViewBuilder private var chosen: some View {
    if isNarrow, let state = model.state, state.view == .one { StepButtons(state: state, model: model) }
    if let state = model.state { StudentPicker(state: state, model: model) }
    ReportPicker(desk: model.desk, classId: model.classId, reports: reports, report: report)
    if !model.copies.isEmpty {
      Picker(
        Labels.copy,
        selection: Binding {
          model.copyId
        } set: { id in
          Task { await model.open(copy: id) }
        }
      ) {
        Text(Labels.live).tag("")
        ForEach(model.copies, id: \.id) { Text($0.name).tag($0.id) }
      }
      .labelsHidden()
      .fixedSize()
    }
  }

  @ViewBuilder private var buttons: some View {
    if isNarrow {
      Toggle(
        Labels.parts,
        isOn: Binding {
          model.isPanelOpen && !model.isHidden
        } set: {
          (model.isPanelOpen, model.isHidden) = ($0, false)
        }
      )
      .toggleStyle(.button)
      .focused($isOnParts)
    }
    Button(model.copyId.isEmpty ? Labels.printReports : Labels.printCopy, action: print)
      .buttonStyle(.borderedProminent)
      .keyboardShortcut("p")
      .disabled(model.state == nil)
  }
}

/// Whose reports print. The list stays open while students are ticked.
private struct StudentPicker: View {
  let state: Rules.PrintPageState
  let model: PrintReportsModel
  @State private var isOpen = false

  var body: some View {
    Button {
      isOpen = true
    } label: {
      HStack(spacing: Look.space1) {
        Text(state.picked).lineLimit(1)
        Image(systemName: "chevron.down").imageScale(.small)
      }
    }
    .accessibilityLabel("\(Labels.selectStudents): \(state.picked)")
    .popover(isPresented: $isOpen, arrowEdge: .bottom) {
      VStack(alignment: .leading, spacing: Look.space2) {
        HStack {
          Button(Labels.selectAll) { model.does("pickAll") }
          Button(Labels.deselectAll) { model.does("pickNobody") }
        }
        ScrollView {
          VStack(alignment: .leading, spacing: 4) {
            ForEach(state.students, id: \.id) { student in
              Toggle(
                student.name,
                isOn: Binding {
                  student.isPicked
                } set: { _ in
                  model.does("tick", student.id.rawValue)
                }
              )
              .toggleStyle(.checkbox)
            }
          }
          .frame(maxWidth: .infinity, alignment: .leading)
        }
        .frame(maxHeight: 420)
      }
      .padding(Look.space3)
      .frame(width: 260)
    }
  }
}

/// Previous and Next Student. They stop at both ends.
private struct StepButtons: View {
  let state: Rules.PrintPageState
  let model: PrintReportsModel

  var body: some View {
    HStack(spacing: 2) {
      arrow("chevron.left", Labels.previousStudent, "-1", isOn: state.canBack)
      arrow("chevron.right", Labels.nextStudent, "1", isOn: state.canNext)
    }
  }

  private func arrow(_ icon: String, _ name: String, _ by: String, isOn: Bool) -> some View {
    Button(name, systemImage: icon) { if isOn { model.does("step", by) } }
      .labelStyle(.iconOnly)
      .foregroundStyle(isOn ? Look.text : Look.text3)
      .help(name)
      .onKeyPress(.leftArrow) { step("-1", state.canBack) }
      .onKeyPress(.rightArrow) { step("1", state.canNext) }
      .accessibilityHint(isOn ? "" : "dimmed")
  }

  private func step(_ by: String, _ isOn: Bool) -> KeyPress.Result {
    if isOn { model.does("step", by) }
    return .handled
  }
}

/// The line above the pages: how they will print, and how they are shown.
private struct CanvasHead: View {
  let state: Rules.PrintPageState
  let model: PrintReportsModel
  let isNarrow: Bool

  var body: some View {
    HStack(spacing: Look.space3) {
      if state.view == .one, !isNarrow { StepButtons(state: state, model: model) }
      line.frame(maxWidth: .infinity, alignment: .leading)
      zoom
      if model.copyId.isEmpty {
        choice(Labels.paper, state.paper.rawValue, [("letter", Labels.letter), ("legal", Labels.legal)]) {
          model.does("paper", $0)
        }
      }
      choice(Labels.view, state.view.rawValue, [("one", Labels.oneStudent), ("all", Labels.everyone)]) {
        model.does("view", $0)
      }
      Button(model.isHidden ? Labels.showPanels : Labels.hidePanels) { model.isHidden.toggle() }
    }
    .font(.system(size: Look.textSm))
    .controlSize(.small)
    .padding(.horizontal, Look.space3)
    .frame(minHeight: 40)
    .background(Look.surface)
    .overlay(alignment: .bottom) { Look.dividerSubtle.frame(height: 1) }
  }

  @ViewBuilder private var line: some View {
    if model.copyId.isEmpty {
      if state.tooLong.isEmpty {
        Text(state.line).lineLimit(2)
      } else {
        Text("\(state.line) · \(Text(state.tooLong).foregroundStyle(Look.noticeText))").lineLimit(2)
      }
    } else {
      Text(model.copyPaper == .legal ? PrintWords.loadLegal : PrintWords.loadLetter)
    }
  }

  private var zoom: some View {
    HStack(spacing: 2) {
      step("minus", Labels.zoomOut, state.zoomOut)
      Menu(state.zoomName) {
        ForEach(state.zooms, id: \.id) { zoom in
          Toggle(
            zoom.name,
            isOn: Binding {
              zoom.id == state.zoom
            } set: { _ in
              model.does("zoom", zoom.id)
            })
        }
      }
      .fixedSize()
      .accessibilityLabel("\(Labels.zoom): \(state.zoomName)")
      step("plus", Labels.zoomIn, state.zoomIn)
    }
  }

  private func step(_ icon: String, _ name: String, _ to: String) -> some View {
    Button(name, systemImage: icon) { model.does("zoom", to) }.labelStyle(.iconOnly).disabled(to.isEmpty).help(name)
  }

  private func choice(
    _ name: String, _ chosen: String, _ choices: [(id: String, name: String)], _ choose: @escaping (String) -> Void
  ) -> some View {
    Picker(name, selection: Binding(get: { chosen }, set: choose)) {
      ForEach(choices, id: \.id) { Text($0.name).tag($0.id) }
    }
    .pickerStyle(.segmented)
    .labelsHidden()
    .fixedSize()
  }
}

/// What opens over the pages, and what they say of something just done.
private struct PrintOver: ViewModifier {
  let model: PrintReportsModel
  let write: (Door.StudentId) -> Void
  let print: () -> Void

  func body(content: Content) -> some View {
    @Bindable var model = model
    let choosing = model.state?.choosing
    content
      .overlay(alignment: .bottom) {
        VStack(spacing: Look.space2) {
          if choosing == nil { PrintMessage(model: model) }
          if let after = model.after { AfterPrint(after: after, model: model) }
        }
      }
      .sheet(
        isPresented: Binding {
          choosing != nil
        } set: {
          if !$0 { model.does("closeWork") }
        }
      ) { ChooseWork(model: model) }
      .sheet(
        isPresented: Binding {
          model.elsewhere != nil
        } set: {
          if !$0 { model.closeElsewhere() }
        }
      ) { if let elsewhere = model.elsewhere { UseElsewhere(elsewhere: elsewhere, model: model) } }
      .sheet(
        isPresented: Binding {
          model.isBoxOpen
        } set: {
          if !$0, model.isBoxOpen { model.closeBox() }
        }
      ) { ReportsPrintBox(model: model, write: write) }
  }
}

/// What a change did, with Undo. It goes by itself after ten seconds.
struct PrintMessage: View {
  let model: PrintReportsModel

  var body: some View {
    if let words = model.told?.words ?? model.state?.told?.words {
      UndoMessage(words: words) { model.takeBack() }
        .spoken(words)
        .task(id: model.told?.id.uuidString ?? "\(model.state?.told?.key ?? 0)") {
          if (try? await Task.sleep(for: .seconds(10))) != nil { model.forget() }
        }
    }
  }
}

/// After a print: what was kept, and the way to say that it didn't print.
private struct AfterPrint: View {
  let after: PrintReportsModel.After
  let model: PrintReportsModel

  var body: some View {
    if after.copyId != nil {
      HStack(spacing: Look.space3) {
        Text(Labels.savedAsPrinted).bold()
        Button(Labels.didNotPrint) { model.didNotPrint() }
        Button(Labels.close, systemImage: "xmark") { model.after = nil }.labelStyle(.iconOnly)
      }
      .padding(.horizontal, Look.space4)
      .padding(.vertical, Look.space3)
      .modifier(Paper())
      .padding(.bottom, UndoMessage.under)
      .spoken(Labels.savedAsPrinted)
    }
  }
}
