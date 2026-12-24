import SwiftUI
import TeacherKit

private typealias Labels = Rules.ClassSettingsLabels

/// Class Settings, on one class: its name and counts, and a tab for each part (features/class-settings/web). Every class
/// is in the student list's place beside it.
struct ClassSettingsPage: View {
  let desk: Desk
  let tab: String
  @State private var model: ClassSettingsModel
  @State private var students: ClassStudentsModel
  @State private var talk: SettingsTalk
  @State private var grading: GradingModel
  @State private var terms: TermsModel
  @State private var competencies: CompetenciesModel
  @State private var studentPage: StudentPageModel
  @State private var reflect: ReflectModel

  init(desk: Desk, classId: Door.ClassId, tab: String) {
    (self.desk, self.tab) = (desk, tab)
    _model = State(initialValue: ClassSettingsModel(desk, classId))
    _students = State(initialValue: ClassStudentsModel(desk, classId))
    let talk = SettingsTalk()
    _talk = State(initialValue: talk)
    _competencies = State(initialValue: CompetenciesModel(desk, classId, talk))
    _reflect = State(initialValue: ReflectModel(desk, classId, talk))
    _studentPage = State(initialValue: StudentPageModel(desk, classId, talk))
    _terms = State(initialValue: TermsModel(desk, classId, talk))
    _grading = State(initialValue: GradingModel(desk, classId, talk))
  }

  var body: some View {
    if tab == ClassSettingsList.new { NewClassPage(desk: desk) } else { page }
  }

  private var page: some View {
    VStack(spacing: 0) {
      OfflineLine()
      if let details = model.details {
        VStack(alignment: .leading, spacing: Look.space3) {
          top(details)
          if details.students != nil {
            tabs
            panel(details).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
          }
        }
        .padding([.horizontal, .top], Look.space4)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
      } else if model.isGone {
        NothingToShow(title: Labels.failed).frame(maxHeight: .infinity)
      } else {
        ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
      }
    }
    .reads(desk.version) { try await model.read() }
    .task { await model.look() }
    .foregroundStyle(Look.text)
    .modifier(SettingsTalks(talk: talk))
    .task {
      if !desk.classSettings.says.isEmpty {
        talk.say(desk.classSettings.says)
        desk.classSettings.says = ""
      }
    }
    .onAppear {
      // Quitting and signing out save the box being typed in.
      desk.finish = { [weak model, weak students, weak competencies] in
        await model?.boxes.finish()
        await students?.boxes.finish()
        await competencies?.boxes.finish()
      }
    }
    .onDisappear {
      Task {
        await model.boxes.finish()
        await students.boxes.finish()
        await competencies.boxes.finish()
      }
    }
  }

  private func top(_ details: Door.ClassDetails) -> some View {
    HStack(alignment: .top, spacing: Look.space3) {
      VStack(alignment: .leading, spacing: Look.space1) {
        Text(details.name)
          .font(.system(size: Look.text2xl, weight: .bold))
          .lineLimit(2)
          .accessibilityAddTraits(.isHeader)
          .accessibilityHeading(.h1)
        if details.students == nil {
          ClassNotRead(problem: details.problem, model: model)
        } else {
          HStack(spacing: Look.space2) {
            Text(model.header).foregroundStyle(Look.text2)
            if details.archived { Chip(words: Labels.archived, ink: Look.text2) }
          }
          .font(.system(size: Look.textBase))
        }
      }
      Spacer(minLength: 0)
      if !desk.isListOpen { ClassSettingsMenu(classId: details.id, tab: tab) }
      if details.archived {
        Link(Labels.openGradebook, destination: details.id.today("/gradebook")).buttonStyle(.bordered)
      } else {
        Button(Labels.openGradebook) {
          Task {
            await desk.openClass(details.id)
            desk.place = .page(.gradebook)
          }
        }
      }
      ClassActionsMenu(desk: desk, classId: model.classId, talk: talk, today: today)
    }
  }

  private var today: URL { Today.classSettings(model.classId, tab: tab) }

  /// Side by side where there is room, or a menu of them.
  private var tabs: some View {
    let chosen = Binding {
      tab
    } set: {
      desk.place = .classSettings(model.classId, tab: $0)
    }
    let picker = Picker(Labels.classSettings, selection: chosen) {
      ForEach(model.tabs) { Text($0.name).tag($0.id) }
    }
    .labelsHidden()
    .fixedSize()
    return ViewThatFits(in: .horizontal) {
      picker.pickerStyle(.segmented)
      picker.pickerStyle(.menu)
    }
  }

  @ViewBuilder private func panel(_ details: Door.ClassDetails) -> some View {
    switch tab {
    case "details": ScrollView { ClassDetailsTab(details: details, model: model).padding(.bottom, Look.space5) }
    case "students": ClassStudentsTab(model: students, today: today)
    case "grading": GradingTabView(model: grading)
    case "terms": TermsTabView(model: terms)
    case "questionnaires": ReflectTabView(model: reflect, className: details.name)
    case "student-page": StudentPageTabView(model: studentPage, className: details.name)
    case "competencies": CompetenciesTabView(model: competencies, grade: details.grade)
    default:
      ContentUnavailableView {
        Text(model.tabs.first { $0.id == tab }?.name ?? "")
      } description: {
        Text(Labels.notBuilt)
      } actions: {
        Link(Labels.openInToday, destination: today)
      }
    }
  }
}

/// In place of a class that is still loading, or didn't.
private struct ClassNotRead: View {
  let problem: Door.NotRead?
  let model: ClassSettingsModel

  var body: some View {
    if let problem {
      VStack(alignment: .leading, spacing: Look.space2) {
        Text(problem == .offline ? Labels.offline : Labels.failed)
        Button(model.isTrying ? Labels.tryingAgain : Labels.tryAgain) { model.tryAgain() }.disabled(model.isTrying)
      }
    } else {
      Text(Labels.loading).foregroundStyle(Look.text2)
    }
  }
}
