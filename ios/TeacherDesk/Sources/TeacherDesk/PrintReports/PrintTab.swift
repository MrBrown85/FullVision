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
      ReportingBar(desk: desk, wraps: isNarrow) {
        PrintTools(model: model, reports: reports, report: report, isNarrow: isNarrow) { print() }
      }
      HStack(spacing: 0) {
        if !isNarrow { panel }
        // On a narrow window it opens over the pages.
        canvas.overlay(alignment: .leading) {
          if isNarrow, model.isPanelOpen {
            // The shadow is the panel's as a whole, not of each thing in it.
            panel.background { Look.surface.shadow(radius: 12) }.onExitCommand { model.isPanelOpen = false }
          }
        }
      }
    }
    // As wide as the window gives, not as its tools want.
    .frame(minWidth: 0, maxWidth: .infinity, alignment: .topLeading)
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
      (desk.isListAway, desk.reportsKept.wanted) = (false, nil)
      model.close()
    }
    .modifier(PrintOver(model: model, write: write, print: print))
    .onAppear { desk.reportsKept.printing = model }
    .modifier(HearsUndo())
    .modifier(TakesUndo(last: model.state?.told?.key) { model.undoLast() })
    .spoken(model.state?.said)
  }

  @ViewBuilder private var panel: some View {
    if !model.isHidden, let state = model.state {
      HStack(spacing: 0) {
        PartsPanel(panel: state.panel, model: model).frame(width: 272)
        Look.dividerMedium.frame(width: 1)
      }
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
      HousePicker(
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
      .toggleStyle(.housePress)
      .focused($isOnParts)
    }
    Button(action: print) {
      Text(model.copyId.isEmpty ? Labels.printReports : Labels.printCopy).frame(minWidth: 152 - 2 * Look.space4)
    }
    .buttonStyle(.main)
    .keyboardShortcut("p")
    .disabled(model.state == nil)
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
      .box(
        isPresented: Binding {
          choosing != nil
        } set: {
          if !$0 { model.does("closeWork") }
        }
      ) { ChooseWork(model: model) }
      .box(
        isPresented: Binding {
          model.elsewhere != nil
        } set: {
          if !$0 { model.closeElsewhere() }
        }
      ) { if let elsewhere = model.elsewhere { UseElsewhere(elsewhere: elsewhere, model: model) } }
      .box(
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
      UndoMessage(words: words) { model.takeBack() }.modifier(MidWindow())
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
