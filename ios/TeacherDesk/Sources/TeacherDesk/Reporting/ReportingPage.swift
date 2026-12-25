import SwiftUI
import TeacherKit

private typealias Labels = Rules.ReportingLabels

/// Reporting: Write Comments, and Print Reports (app/ReportingPage.tsx).
struct ReportingPage: View {
  let desk: Desk
  let classId: Door.ClassId
  @State private var model: WriteCommentsModel

  init(desk: Desk, classId: Door.ClassId) {
    (self.desk, self.classId) = (desk, classId)
    _model = State(initialValue: WriteCommentsModel(desk, classId))
  }

  var body: some View {
    VStack(spacing: 0) {
      OfflineLine()
      if desk.isPrintingReports {
        if let page = model.page {
          PrintTab(desk: desk, classId: classId, reports: page.reports, report: page.report) { student in
            (desk.commentOn, desk.isPrintingReports) = (student, false)
          }
        } else {
          ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
        }
      } else {
        ReportingBar(desk: desk, wraps: true) { CommentTools(model: model) }
        comments
      }
    }
    .modifier(CommentsOver(model: model))
    .onGeometryChange(for: CGSize.self) {
      $0.size
    } action: {
      model.room = $0
    }
    .reads(model.asked) { [asked = model.asked] in try await model.read(asked) }
    .task { await model.load() }
    .task(id: desk.version) { model.readNotes() }
    .task(id: model.page?.report) { await model.offerReview() }
    // Once Write Comments has settled, Print Reports' empty page is made ready.
    .task(id: desk.isPrintingReports) {
      guard !desk.isPrintingReports, (try? await Task.sleep(for: .seconds(1))) != nil else { return }
      desk.reportsKept.warm(desk, classId)
    }
    .foregroundStyle(Look.text)
    .onAppear { desk.reportsKept.comments = model }
    // Another visit opens on now's report again.
    .onDisappear {
      // It opens on Write Comments again, unless something opens Print Reports.
      if desk.place != .page(.reporting) { desk.isPrintingReports = false }
      desk.reportsKept.coolDown()
      Task {
        await model.leaveTyping()
        try? await desk.door.showReport(classId, report: nil)
      }
    }
  }

  @ViewBuilder private var comments: some View {
    if let page = model.page {
      if let shown = page.shown, let writing = model.shown {
        WritingPage(shown: shown, writing: writing, model: model).id(ObjectIdentifier(model.visit))
      } else {
        let empty = page.shown == nil ? page.empty : model.waits ?? page.empty
        NothingToShow(
          title: empty.title, hint: empty.hint,
          tryAgain: empty.canTryAgain ? { Task { try? await desk.door.trySavingAgain() } } : nil
        )
        .frame(maxHeight: .infinity)
      }
    } else {
      ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
    }
  }
}

/// The two tabs, and what else stands in the bar with the one that is open.
struct ReportingBar<Tools: View>: View {
  let desk: Desk
  /// The tabs go over the tools where one row would cut them. Print Reports' own tools make room themselves.
  var wraps = false
  @ViewBuilder let tools: Tools

  var body: some View {
    Group {
      if wraps {
        ViewThatFits(in: .horizontal) {
          row
          VStack(alignment: .leading, spacing: Look.space2) {
            tabs
            HStack(spacing: Look.space2) { tools }
          }
        }
      } else {
        row
      }
    }
    .frame(minHeight: 26)
    .padding(.horizontal, Look.space3)
    .padding(.vertical, 10)
    .background(Look.surface)
    .overlay(alignment: .bottom) { Look.dividerMedium.frame(height: 0.5) }
  }

  private var row: some View {
    HStack(spacing: Look.space2) {
      tabs
      tools
    }
  }

  private var tabs: some View {
    Segments(Labels.tabs, selection: Bindable(desk).isPrintingReports) {
      Text(Labels.writeComments).help(Labels.writeCommentsTip).tag(false)
      Text(Labels.printReports).help(Labels.printReportsTip).tag(true)
    }
    .labelsHidden()
    .fixedSize()
  }
}

/// The report worked on, how many are ready, and Approve and Next.
private struct CommentTools: View {
  let model: WriteCommentsModel

  var body: some View {
    if let page = model.page {
      Wrapping(across: Look.space2, down: Look.space2) {
        ReportPicker(desk: model.desk, classId: model.classId, reports: page.reports, report: page.report)
      }
      Spacer(minLength: 0)
      if let ready = page.ready { Ready(ready: ready) }
      if model.shown != nil {
        HouseMenu {
          Button(Labels.editStudent, systemImage: "pencil") { model.edit() }
          Button(Labels.sources, systemImage: "info.circle") { model.sheet = .sources }
        } label: {
          Image(systemName: "ellipsis")
        }
        .menuKind(.more)
        .menuIndicator(.hidden)
        .fixedSize()
        .accessibilityLabel(Labels.more)
        approve
      }
    }
  }

  private var approve: some View {
    Button {
      model.approve()
    } label: {
      Text(model.isDone ? Labels.toPrint : Labels.approve).frame(minWidth: 144)
    }
    .buttonStyle(.main)
    .keyboardShortcut(model.canApproveByKey ? KeyboardShortcut(.return, modifiers: .command) : nil)
    .help(model.isDone ? Labels.toPrintTip : Labels.approveTip)
  }
}

struct ReportPicker: View {
  let desk: Desk
  let classId: Door.ClassId
  let reports: [Door.Report]
  let report: Double

  var body: some View {
    HousePicker(
      Labels.report,
      selection: Binding {
        report
      } set: { report in
        Task { try? await desk.door.showReport(classId, report: report) }
      }
    ) {
      ForEach(reports, id: \.number) { Text($0.name).tag($0.number) }
    }
    .labelsHidden()
    .fixedSize()
    .help(Labels.reportTip)
  }
}

private struct Ready: View {
  let ready: Rules.ReadyCount

  var body: some View {
    HStack(spacing: 10) {
      Look.segTrack
        .overlay(alignment: .leading) {
          (ready.isAll ? Look.score3 : Look.activeFill).frame(width: 64 * ready.ready / max(ready.all, 1))
        }
        .frame(width: 64, height: 6)
        .clipShape(.rect(cornerRadius: 3))
        .accessibilityElement()
        .accessibilityLabel(Labels.studentsReady)
        .accessibilityValue(ready.words)
      Text(ready.words)
        .font(.system(size: Look.textSm, weight: .semibold))
        .monospacedDigit()
        .foregroundStyle(ready.isAll ? Look.score3Text : Look.text)
        .accessibilityHidden(true)
    }
    .fixedSize()
  }
}

/// What opens over the page, and what it says of something just done.
private struct CommentsOver: ViewModifier {
  let model: WriteCommentsModel

  func body(content: Content) -> some View {
    @Bindable var model = model
    content
      .overlay(alignment: .bottom) { if model.sheet == nil { CommentMessage(model: model).modifier(MidWindow()) } }
      .box(item: $model.sheet) { sheet in
        if let place = model.place { shown(sheet, place).environment(model.desk) }
      }
      .sheet(item: $model.grading) { grader in
        GraderSheet(grader: grader, room: model.room).onDisappear { Task { await model.graded(grader) } }
      }
      .box(item: $model.editing) { EditStudentSheet(edited: $0, classId: model.classId) }
      .spoken(model.told?.words)
  }

  @ViewBuilder private func shown(_ sheet: WriteCommentsModel.Sheet, _ place: Rules.CommentPlace) -> some View {
    switch sheet {
    case .sources: SourcesSheet(model: model, place: place)
    case .both: BothSheet(model: model, place: place)
    case .review: ReviewSheet(model: model, report: place.report)
    case .bank(let part, let gap, let step): BankSheet(model: model, place: place, part: part, gap: gap, step: step)
    }
  }
}

/// In the middle of the window, as the web's message is, though the student list is beside the page.
struct MidWindow: ViewModifier {
  @State private var aside: CGFloat = 0

  func body(content: Content) -> some View {
    content
      .frame(maxWidth: .infinity)
      .offset(x: -aside)
      .onGeometryChange(for: CGFloat.self) {
        // The page ends where the window does.
        $0.frame(in: .global).minX / 2
      } action: {
        aside = $0
      }
  }
}

/// What a press did, for six seconds. It is in the Comment Bank while that is over the page.
struct CommentMessage: View {
  let model: WriteCommentsModel

  var body: some View {
    if let told = model.told {
      UndoMessage(words: told.words, undo: told.undo == nil ? nil : { model.takeBack() })
        .task(id: told.id) {
          if (try? await Task.sleep(for: .seconds(6))) != nil { model.forget(told) }
        }
    }
  }
}
