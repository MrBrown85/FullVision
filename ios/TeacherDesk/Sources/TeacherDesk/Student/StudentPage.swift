import SwiftUI
import TeacherKit

private typealias Labels = Rules.StudentLabels

/// One student: who they are, how they are doing, and a tab for each part of their record (features/student/web).
struct StudentPage: View {
  let desk: Desk
  let studentId: Door.StudentId
  @State private var model: StudentModel

  init(desk: Desk, classId: Door.ClassId, studentId: Door.StudentId) {
    (self.desk, self.studentId) = (desk, studentId)
    _model = State(initialValue: StudentModel(desk, classId))
  }

  var body: some View {
    let page = model.page(of: studentId)
    let asked = StudentModel.Asked(student: studentId, tab: model.tab, version: desk.version)
    VStack(spacing: 0) {
      OfflineLine()
      switch page?.state {
      case .notFound:
        notice(Labels.notFound, Labels.notFoundWhy) {
          Button(Labels.toDashboard) { desk.place = .page(.dashboard) }
        }
      case .archived:
        notice(nil, Labels.archived) {
          Link(Labels.openToday, destination: Today.page(page?.today ?? ""))
        }
      case .failed:
        NothingToShow(title: Shared.classFailed, hint: Shared.classFailedWhy) {
          Task { try? await desk.door.trySavingAgain() }
        }
        .frame(maxHeight: .infinity)
      case .coming, .closed: ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
      case .found, nil:
        StudentBar(model: model, shown: page?.shown)
        ScrollView {
          if let shown = page?.shown {
            VStack(spacing: Look.space3) {
              if let notice = page?.notice { StudentNotice(says: notice) }
              StudentHeader(shown: shown)
              StudentTabs(shown: shown, choose: model.choose) {
                notice(nil, Labels.notBuilt) {
                  Link(Labels.openToday, destination: Today.page(page?.today ?? ""))
                }
              }
            }
            .padding([.horizontal, .top], Look.space3)
            .padding(.bottom, Look.space5)
          }
        }
      }
    }
    .reads(asked, about: studentId, again: model.openAgain) {
      try await model.read(asked)
      if !Task.isCancelled { await model.look() }
    }
    .foregroundStyle(Look.text)
    .navigationTitle("FullVision — \(page?.shown?.student.name ?? Labels.student)")
    .focusedSceneValue(model)
    .spoken(page?.notice.map(StudentNotice.words))
  }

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

/// The way back, the students either side, and what opens in today's FullVision.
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
      .buttonStyle(.plain)
      .fontWeight(.semibold)
      .frame(minHeight: 26)
      HStack(spacing: Look.space1) {
        step("‹", Labels.previous, to: shown?.before)
        step("›", Labels.next, to: shown?.after)
      }
      if let shown {
        let today = Today.page(model.today ?? "")
        Group {
          if shown.figures.hasStudentPage { Link(Labels.viewAsStudent, destination: today) }
          Link(Labels.editStudent, destination: today)
        }
        .font(.system(size: Look.textSm, weight: .semibold))
        .foregroundStyle(Look.link)
        .frame(minHeight: 26)
      }
    }
    .font(.system(size: Look.textBase))
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.horizontal, Look.space3)
    .padding(.vertical, 10)
    .background(Look.surface)
    .overlay(alignment: .bottom) { Look.dividerMedium.frame(height: 0.5) }
  }

  /// At the end of the class it isn't `disabled`, which would drop the keyboard's place: it looks it, and VoiceOver
  /// hears it is.
  private func step(_ sign: String, _ way: String, to student: Door.Student?) -> some View {
    let words = student.map { "\(way): \($0.name)" } ?? way
    let isEnd = shown != nil && student == nil
    return Button(sign) { model.go(to: student) }
      .buttonStyle(.bordered)
      .opacity(isEnd ? 0.45 : 1)
      .help(student == nil ? "" : words)
      .accessibilityRepresentation { Button(words) { model.go(to: student) }.disabled(student == nil) }
  }
}
