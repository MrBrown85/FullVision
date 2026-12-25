import AppKit
import SwiftUI
import TeacherKit

private typealias Labels = Rules.StudentLabels

/// One student: who they are, how they are doing, and a tab for each part of their record (features/student/web).
struct StudentPage: View {
  let desk: Desk
  let studentId: Door.StudentId
  @State private var model: StudentModel
  @State private var fullScreen = FullScreenOverview()
  @State private var isNarrow = false
  /// The student asked for is a while coming: the last one's page goes.
  @State private var isLate = false

  init(desk: Desk, classId: Door.ClassId, studentId: Door.StudentId) {
    (self.desk, self.studentId) = (desk, studentId)
    _model = State(initialValue: StudentModel(desk, classId))
  }

  var body: some View {
    let own = model.page(of: studentId)
    // The last student's stays, under their own name, until the next one's is here: then it changes once.
    let page = own ?? (isLate ? nil : model.last)
    let asked = StudentModel.Asked(student: studentId, tab: model.tab, version: desk.version)
    VStack(spacing: 0) {
      OfflineLine()
      switch page?.state {
      case .notFound:
        notice(Labels.notFound, Labels.notFoundWhy) {
          Button(Labels.toDashboard) { desk.place = .page(.dashboard) }
        }
      case .failed:
        NothingToShow(title: Shared.classFailed, hint: Shared.classFailedWhy) {
          Task { try? await desk.door.trySavingAgain() }
        }
        .frame(maxHeight: .infinity)
      case .coming, .closed: ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
      case .found, nil:
        StudentBar(model: model, shown: page?.shown)
        ScrollViewReader { scroll in
          ScrollView {
            if let shown = page?.shown {
              VStack(spacing: Look.space3) {
                if let notice = page?.notice { StudentNotice(says: notice) }
                StudentHeader(shown: shown, writeComments: model.writeComments)
                StudentTabs(shown: shown, choose: model.choose) {
                  StudentTabPart(shown: shown, model: model, scroll: scroll) {
                    fullScreen.open(model, over: NSApp.keyWindow)
                  }
                  // Every tab starts afresh for the next student. The Overview holds nothing of its own, so it only changes.
                  .id(shown.tab == .overview ? ObjectIdentifier(model) : ObjectIdentifier(model.visit))
                }
              }
              .padding([.horizontal, .top], Look.space3)
              .padding(.bottom, Look.space5)
              .id(Self.top)
            }
          }
          .onChange(of: ObjectIdentifier(model.visit)) { scroll.scrollTo(Self.top, anchor: .top) }
        }
        .allowsHitTesting(own != nil)
      }
    }
    .environment(\.isNarrowPage, isNarrow)
    .onGeometryChange(for: CGSize.self) {
      $0.size
    } action: {
      model.room = $0
      isNarrow = $0.width < 900
    }
    .reads(asked, about: studentId, again: model.openAgain) {
      try await model.read(asked)
      if !Task.isCancelled { await model.look() }
    }
    .task(id: own == nil ? studentId : nil) {
      isLate = false
      if own == nil, (try? await Task.sleep(for: .milliseconds(300))) != nil { isLate = true }
    }
    .modifier(StudentOver(model: model, fullScreen: fullScreen))
    .foregroundStyle(Look.text)
    .navigationTitle("FullVision — \(page?.shown?.student.name ?? Labels.student)")
    .focusedSceneValue(model)
    .onChange(of: model.visit.isUnsaved) { model.keepUnsaved($1) }
    .onDisappear {
      model.keepUnsaved(false)
      model.sendHeld()
    }
    .spoken(page?.notice.map(StudentNotice.words))
  }

  private static let top = "student-top"

  private func notice(_ title: String?, _ words: String, @ViewBuilder _ way: () -> some View) -> some View {
    ContentUnavailableView {
      if let title { Text(title) }
    } description: {
      Text(words)
    } actions: {
      way()
    }
  }
}

/// What opens over the page, and what it says of something just done.
private struct StudentOver: ViewModifier {
  let model: StudentModel
  let fullScreen: FullScreenOverview

  func body(content: Content) -> some View {
    @Bindable var model = model
    content
      .overlay(alignment: .bottom) {
        if let told = model.told {
          UndoMessage(words: told.words, undo: told.undo == nil ? nil : { model.takeBack() })
            .task(id: told.id) {
              if (try? await Task.sleep(for: .seconds(10))) != nil { model.forget(told) }
            }
        }
      }
      .modifier(GradesOver(model: model, isOverPages: false))
      .box(item: $model.editing) { edited in
        EditStudentSheet(edited: edited, classId: model.classId).onDisappear { model.edited(edited) }
      }
      .box(item: $model.previewing) { StudentPreviewSheet(preview: $0, room: model.room) }
      .spoken(model.told?.words)
      .onDisappear { fullScreen.close() }
  }
}

/// That what shows may not be all there is.
private struct StudentNotice: View {
  let says: Rules.StudentNotice
  @Environment(Desk.self) private var desk

  static func words(_ says: Rules.StudentNotice) -> String {
    says == .failed ? "\(Shared.classFailed). \(Shared.classFailedWhy)" : Labels.checking
  }

  var body: some View {
    Wrapping(across: Look.space2, down: Look.space1) {
      if says == .failed {
        Text(Shared.classFailed).bold()
        Text(Shared.classFailedWhy)
        Button(Shared.tryAgain) { Task { try? await desk.door.trySavingAgain() } }
      } else {
        Text(Labels.checking)
      }
    }
    .font(.system(size: Look.textSm))
    .foregroundStyle(Look.noticeText)
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.horizontal, Look.space3)
    .padding(.vertical, Look.space2)
    .background(Look.noticeBg, in: .rect(cornerRadius: Look.radiusSm))
  }
}

/// The way back, the students either side, and what to do about this one.
private struct StudentBar: View {
  let model: StudentModel
  let shown: Rules.StudentPageShown?

  var body: some View {
    Wrapping(across: Look.space3, down: Look.space1) {
      HStack(spacing: Look.space2) {
        Button(Page.dashboard.name) { model.desk.place = .page(.dashboard) }.foregroundStyle(Look.link)
        Text("›").foregroundStyle(Look.text3).accessibilityHidden(true)
        Text(shown?.student.name ?? "").lineLimit(1)
      }
      .buttonStyle(.bare)
      .font(.system(size: Look.textMd, weight: .semibold))
      .frame(minHeight: Look.controlH)
      HStack(spacing: Look.space1) {
        step("‹", Labels.previous, to: shown?.before)
        step("›", Labels.next, to: shown?.after)
      }
      if let shown {
        Group {
          if shown.figures.hasStudentPage { Button(Labels.viewAsStudent, action: model.preview) }
          Button(Labels.editStudent, action: model.edit)
        }
        .buttonStyle(.outline)
      }
    }
    .font(.system(size: Look.textBase))
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.horizontal, Look.space3)
    .padding(.vertical, 10)
    .background(Look.surface)
    .overlay(alignment: .bottom) { Look.dividerMedium.frame(height: 1) }
  }

  /// At the end of the class it isn't `disabled`, which would drop the keyboard's place: it looks it, and VoiceOver
  /// hears it is.
  private func step(_ sign: String, _ way: String, to student: Door.Student?) -> some View {
    let words = student.map { "\(way): \($0.name)" } ?? way
    let isEnd = shown != nil && student == nil
    return Button(sign) { model.go(to: student) }
      .buttonStyle(.outline)
      .opacity(isEnd ? 0.45 : 1)
      .help(student == nil ? "" : words)
      .accessibilityRepresentation { Button(words) { model.go(to: student) }.disabled(student == nil) }
  }
}
