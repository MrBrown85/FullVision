import SwiftUI
import TeacherKit

private typealias Labels = Rules.DashboardLabels

/// The Dashboard: the class at a glance, the row that fills the window, and the students (features/dashboard/web).
struct DashboardPage: View {
  let desk: Desk
  @State private var model: DashboardModel
  @State private var row: RowModel
  @State private var size = CGSize.zero
  /// How tall the part that scrolls is.
  @State private var tall: CGFloat = 0
  @State private var isRinged = false
  @Environment(\.accessibilityReduceMotion) private var isStill

  init(desk: Desk, classId: Door.ClassId) {
    self.desk = desk
    let model = DashboardModel(desk, classId)
    _model = State(initialValue: model)
    _row = State(initialValue: RowModel(model))
  }

  /// Across the page's boxes. A scroll bar that is always there takes some of it.
  private var across: CGFloat {
    let bar = NSScroller.preferredScrollerStyle == .legacy
    return size.width - 2 * Look.space3 - (bar ? NSScroller.scrollerWidth(for: .regular, scrollerStyle: .legacy) : 0)
  }
  /// In today's window of 900 px, less the student list.
  private var isNarrow: Bool { size.width <= 660 }
  /// In a window under 760 px, less the toolbar.
  private var isShort: Bool { size.height < 708 }

  var body: some View {
    VStack(spacing: 0) {
      OfflineLine()
      bar
      if let shown = model.shown {
        ScrollViewReader { scroll in
          ScrollView { parts(shown).padding(Look.space3).coordinateSpace(.named(MiddleRow.space)) }
            // Drawn before it is seen: the row under the cards is made for the room they leave it.
            .opacity(model.isWhole ? 1 : 0)
            .accessibilityHidden(!model.isWhole)
            .task(id: model.shown == nil) { await model.waitForParts() }
            .onGeometryChange(for: CGFloat.self) {
              $0.size.height
            } action: {
              tall = $0
            }
            .onChange(of: model.toInbox) { showInbox(scroll) }
        }
      } else {
        OpeningPart()
      }
    }
    .reads(desk.version) { try await model.read() }
    // It never shows an archived class, which a student's page may have opened.
    .task(id: desk.classId) { try? await desk.door.leaveArchived() }
    .foregroundStyle(Look.text)
    .macLook()
    .overlay(alignment: .bottom) {
      if model.grading == nil, let grader = model.graded, let told = grader.told {
        UndoMessage(words: told.words, undo: told.change.map { change in { grader.takeBack(change) } })
      }
    }
    .sheet(item: Bindable(model).grading) { grader in
      GraderSheet(grader: grader, room: size).onDisappear { Task { await model.closed(grader) } }
    }
    .modifier(AsksFirst(asked: Bindable(model).asked))
    .focusedSceneValue(model)
    // Again when the internet or the server is back: what didn't load then comes by itself.
    .task(id: [desk.isLocked, model.canLook]) { await model.look() }
    .task(id: [desk.isLocked, model.canLook]) { await model.keepLooking() }
    .onChange(of: model.shown == nil || desk.isLocked, initial: true) {
      if model.shown != nil { model.answerAsked() }
    }
    // Search, Show and Sort hold as the class changes, and start afresh on the next visit.
    .onDisappear { if desk.place != .page(.dashboard) { desk.dashboard.picks = DashboardKept.Picks() } }
    .onGeometryChange(for: CGSize.self) {
      $0.size
    } action: {
      size = $0
    }
  }

  /// Brings the Inbox into view, with a ring round it for a moment.
  private func showInbox(_ scroll: ScrollViewProxy) {
    withAnimation(isStill ? nil : .easeOut(duration: Look.motionBase)) { scroll.scrollTo(InboxTile.name) }
    isRinged = true
    Task {
      try? await Task.sleep(for: .milliseconds(700))
      isRinged = false
    }
  }

  /// The class menu is here only while the student list, which has one, is shut.
  private var bar: some View {
    HStack(spacing: Look.space2) {
      if !desk.isListOpen { ClassMenu(classId: model.classId).fixedSize() }
      Button(Labels.classSettings) { model.openSettings("details") }
        .buttonStyle(.bordered)
        .tint(Look.link)
      Spacer(minLength: 0)
    }
    .frame(minHeight: 26)
    .padding(.horizontal, Look.space3)
    .padding(.vertical, 10)
    .background(Look.surface)
    .overlay(alignment: .bottom) { Look.dividerMedium.frame(height: 0.5) }
  }

  private func parts(_ shown: Rules.Dashboard) -> some View {
    VStack(spacing: Look.space3) {
      if let photos = model.photos, !photos.lines.isEmpty { PhotosWarningPart(says: photos, model: model) }
      if shown.problem.isEmpty {
        GlanceCards(shown: shown, model: model, isNarrow: isNarrow, isShort: isShort)
        if shown.hasNoStudents { noStudents }
        MiddleRow(row: row, windowHeight: tall, width: across, isStacked: isNarrow, isRinged: isRinged)
        if let row = row.shown, row.inbox == nil, !row.questions.isEmpty {
          QuestionsCard(questions: row.questions, page: model)
        }
        if shown.hasStudents { StudentsPart(page: model, width: size.width) }
      } else {
        NothingToShow(
          title: shown.problem, hint: shown.problemText, tryAgain: shown.canTryAgain ? { model.tryAgain() } : nil
        )
        .modifier(Paper())
      }
    }
  }

  private var noStudents: some View {
    VStack(spacing: Look.space2) {
      Text(Labels.noStudents).font(.system(size: Look.textXl, weight: .semibold)).accessibilityAddTraits(.isHeader)
      Text(Labels.howToAdd).foregroundStyle(Look.text2)
      Button(Labels.addStudents) { model.openSettings("students") }
        .buttonStyle(.borderedProminent)
        .padding(.top, Look.space2)
    }
    .font(.system(size: Look.textBase))
    .multilineTextAlignment(.center)
    .frame(maxWidth: .infinity)
    .padding(.horizontal, Look.space6)
    .padding(.vertical, Look.space8)
    .modifier(Paper())
  }
}

/// A line for each class whose photos will soon be deleted. Opening the class keeps them, so there is no other way to put
/// a line away.
private struct PhotosWarningPart: View {
  let says: Rules.PhotosWarning
  let model: DashboardModel

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: Look.radius)
    VStack(alignment: .leading, spacing: Look.space2) {
      ForEach(says.lines, id: \.classId) { line in
        HStack(spacing: Look.space4) {
          Text(line.words).frame(maxWidth: .infinity, alignment: .leading)
          Button(Labels.openClass) { model.open(line) }.fixedSize()
        }
      }
      if !says.more.isEmpty { Text(says.more) }
    }
    .font(.system(size: Look.textBase))
    .padding(.horizontal, Look.space5)
    .padding(.vertical, Look.space3)
    .background(Look.noticeBg, in: shape)
    .overlay { shape.strokeBorder(Look.noticeEdge) }
  }
}
