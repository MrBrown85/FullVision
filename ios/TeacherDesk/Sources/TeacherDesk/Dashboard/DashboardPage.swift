import SwiftUI
import TeacherKit

private typealias Labels = Rules.DashboardLabels

/// The Dashboard: the class at a glance (features/dashboard/web). Its other parts go in `parts`, each in a box.
struct DashboardPage: View {
  let desk: Desk
  @State private var model: DashboardModel
  @State private var size = CGSize.zero

  init(desk: Desk, classId: Door.ClassId) {
    self.desk = desk
    _model = State(initialValue: DashboardModel(desk, classId))
  }

  var body: some View {
    VStack(spacing: 0) {
      OfflineLine()
      bar
      if let shown = model.shown {
        ScrollView { parts(shown).padding(Look.space3) }
      } else {
        ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
      }
    }
    .foregroundStyle(Look.text)
    .overlay(alignment: .bottom) {
      if model.grading == nil, let grader = model.graded, let told = grader.told {
        UndoMessage(words: told.words, undo: told.change.map { change in { grader.takeBack(change) } })
      }
    }
    .sheet(item: Bindable(model).grading) { grader in
      GraderSheet(grader: grader, room: size).onDisappear { Task { await model.closed(grader) } }
    }
    .focusedSceneValue(model)
    .task(id: desk.version) { await model.read() }
    // Again when the internet or the server is back: what didn't load then comes by itself.
    .task(id: [desk.isLocked, model.canLook]) { await model.look() }
    .onGeometryChange(for: CGSize.self) {
      $0.size
    } action: {
      size = $0
    }
  }

  private var course: URLQueryItem { URLQueryItem(name: "course", value: model.classId.rawValue) }

  /// The class menu is here only while the student list, which has one, is shut.
  private var bar: some View {
    HStack(spacing: Look.space2) {
      if !desk.isListOpen { ClassMenu(classId: model.classId).fixedSize() }
      Link(Labels.classSettings, destination: Today.classSettings(model.classId))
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
      if shown.problem.isEmpty {
        GlanceCards(shown: shown, model: model, isNarrow: size.width <= 660)
        if shown.hasNoStudents {
          box(Labels.noStudents) {
            Text(Labels.howToAdd).foregroundStyle(Look.text2)
            Link(
              Labels.addStudents,
              destination: Today.at("/dashboard", [course, URLQueryItem(name: "manage", value: "students")])
            )
            .buttonStyle(.borderedProminent)
            .padding(.top, Look.space2)
          }
        }
      } else {
        box(shown.problem) {
          if !shown.problemText.isEmpty { Text(shown.problemText).foregroundStyle(Look.text2) }
        }
        // VoiceOver hears a failure at once. `spoken` waits for words to change, and these are there from the start.
        .onChange(of: failure(shown), initial: true) { _, failure in
          if let failure { AccessibilityNotification.Announcement(failure).post() }
        }
      }
      VStack(alignment: .leading, spacing: Look.space1) {
        Text(Labels.elsewhere).foregroundStyle(Look.text2)
        Link(Labels.openToday, destination: Today.at("/dashboard", [course]))
          .fontWeight(.semibold)
          .foregroundStyle(Look.link)
      }
      .font(.system(size: Look.textSm))
      .frame(maxWidth: .infinity, alignment: .leading)
      .padding(.horizontal, Look.space5)
      .padding(.vertical, Look.space3)
      .modifier(Paper())
    }
  }

  /// Not that it is still being checked, which passes by itself.
  private func failure(_ shown: Rules.Dashboard) -> String? {
    shown.problem == Labels.classFailedTitle ? "\(shown.problem). \(shown.problemText)" : nil
  }

  private func box(_ title: String, @ViewBuilder _ rest: () -> some View) -> some View {
    VStack(spacing: Look.space2) {
      Text(title).font(.system(size: Look.textXl, weight: .semibold)).accessibilityAddTraits(.isHeader)
      rest()
    }
    .font(.system(size: Look.textBase))
    .multilineTextAlignment(.center)
    .frame(maxWidth: .infinity)
    .padding(.horizontal, Look.space6)
    .padding(.vertical, Look.space8)
    .modifier(Paper())
  }
}
