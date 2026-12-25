import SwiftUI
import TeacherKit

private typealias Labels = Rules.ClassSettingsLabels

/// Re-link Curriculum's first step: the BC courses this class teaches (features/class-settings/web/Relink.tsx).
struct RelinkView: View {
  let model: CompetenciesModel
  let courses: [String]
  let grade: String
  @State private var start: Rules.RelinkStart?
  @State private var picked: [String] = []
  @State private var gradeOn = "8"
  @State private var says = ""
  @State private var isAsking = false

  var body: some View {
    SettingsCard(title: courses.isEmpty ? Labels.linkFirst : Labels.relink) {
      ForEach(start?.dropped ?? [], id: \.self) { line in Notice { Text(line) } }
      CoursePicker(desk: model.desk, grade: $gradeOn, picked: $picked, says: $says, onHere: begin)
      HStack {
        Hint(says)
        Spacer(minLength: 0)
        Button(Labels.cancel) { model.doing = .list }
        Button(Labels.next) { next() }.buttonStyle(.borderedProminent).disabled(picked.isEmpty || isAsking)
      }
    }
  }

  private func begin() async {
    guard start == nil, let start = try? await model.rules.startRelink(courses, grade: grade) else { return }
    (self.start, picked, gradeOn) = (start, start.picked, start.grade)
  }

  private func next() {
    isAsking = true
    Task {
      // One removed on another device is offered back too. Without an answer it goes on with what is known here.
      _ = try? await model.desk.door.askForRemoved(model.classId)
      isAsking = false
      model.review = Rules.ReviewAsked(classId: model.classId, courses: picked, fileName: "", text: "", picks: [])
      model.doing = .review
    }
  }
}

/// A grade's BC courses to tick. A grade with many has a box to find one, and headings by subject
/// (features/class-settings/web/CoursePicker.tsx).
struct CoursePicker: View {
  let desk: Desk
  @Binding var grade: String
  @Binding var picked: [String]
  /// "2 courses selected · 41 competencies"
  @Binding var says: String
  /// Once the curriculum is here.
  var onHere: () async -> Void = {}
  @State private var find = ""
  @State private var now: Rules.CoursesNow?

  private struct Asked: Equatable {
    let grade: String
    let find: String
    let picked: [String]
    let version: Int
  }

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      if now?.state == .here {
        Picker(Labels.grade, selection: $grade) {
          ForEach(["8", "9", "10", "11", "12"], id: \.self) { Text("Grade \($0)").tag($0) }
        }
        .pickerStyle(.segmented)
        .labelsHidden()
        .fixedSize()
        .onChange(of: grade) { find = "" }
        if now?.isLong == true {
          TextField(Labels.findCourse, text: $find, prompt: Text(Labels.findCourse))
            .textFieldStyle(.roundedBorder).labelsHidden().frame(maxWidth: 320)
        }
        if now?.groups.isEmpty == true, !grade.isEmpty { Hint(Labels.noCourse) }
        ForEach(now?.groups ?? [], id: \.subject) { group in
          VStack(alignment: .leading, spacing: 6) {
            if !group.subject.isEmpty {
              Text(group.subject)
                .font(.system(size: Look.textSm, weight: .semibold))
                .foregroundStyle(Look.text2)
                .accessibilityAddTraits(.isHeader)
            }
            ForEach(group.courses, id: \.key) { course($0) }
          }
        }
      } else {
        Text(now?.state == .failed ? Labels.noCurriculum : Labels.loadingCurriculum)
      }
    }
    .task { try? await desk.door.loadCurriculum() }
    .task(id: Asked(grade: grade, find: find, picked: picked, version: desk.version)) {
      let read = try? await desk.door.rules.readCoursesNow(grade, find: find, picked: picked)
      guard !Task.isCancelled, let read else { return }
      if read.state == .here, now?.state != .here { await onHere() }
      (now, says) = (read, read.picked)
    }
  }

  private func course(_ course: Rules.CourseLine) -> some View {
    let isOn = picked.contains(course.key)
    return CourseRow(name: course.name, says: course.counts, isOn: isOn) {
      if isOn { picked.removeAll { $0 == course.key } } else { picked.append(course.key) }
    }
  }
}

/// A course to tick: its own row, in blue once it is (CoursePicker.module.css).
struct CourseRow: View {
  let name: String
  let says: String
  let isOn: Bool
  let press: () -> Void

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: Look.radiusSm)
    Toggle(
      isOn: Binding {
        isOn
      } set: { _ in
        press()
      }
    ) {
      HStack(spacing: Look.space3) {
        Text(name).font(.system(size: Look.textBase, weight: .semibold))
        Spacer(minLength: 0)
        Hint(says)
      }
      .padding(.leading, Look.space1)
      .frame(maxWidth: .infinity)
      .contentShape(.rect)
    }
    .toggleStyle(.checkbox)
    .padding(.horizontal, 14)
    .padding(.vertical, 10)
    .background(isOn ? Look.activeLight : Look.surface, in: shape)
    .overlay { shape.strokeBorder(isOn ? Look.active : Look.border) }
  }
}

/// What Re-link, or a file, would change. Nothing is until Apply Changes
/// (features/class-settings/web/ReviewCompetencies.tsx).
struct ReviewCompetencies: View {
  let model: CompetenciesModel
  let asked: Rules.ReviewAsked
  @State private var now: Rules.ReviewNow?
  @State private var isSameOpen = false

  private struct Asked: Equatable {
    let asked: Rules.ReviewAsked
    let version: Int
  }

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space4) {
      Button(Labels.backToCompetencies) { leave() }.buttonStyle(.link)
      if let now {
        SettingsCard(title: now.title) { Hint("\(now.from). \(Labels.aboutReview)") }
        ForEach(now.groups, id: \.title) { group in
          SettingsCard(title: "\(group.title) (\(group.lines.count))") {
            ForEach(group.lines, id: \.key) { line in
              if line.key != group.lines.first?.key { Divider() }
              ReviewRow(line: line, kind: group.kind) { pick(line.key, $0) }
            }
          }
        }
        if !now.same.isEmpty {
          DisclosureGroup(now.sameTitle, isExpanded: $isSameOpen) {
            VStack(alignment: .leading) { ForEach(now.same, id: \.self) { Text($0) } }
              .frame(maxWidth: .infinity, alignment: .leading)
          }
          .padding(Look.space4)
          .modifier(Paper())
        }
        HStack {
          Text(now.says)
          Spacer(minLength: Look.space3)
          Button(Labels.cancel) { leave() }
          Button(Labels.applyChanges) { Task { await model.apply(asked) } }
            .buttonStyle(.borderedProminent)
            .disabled(!now.canApply)
        }
        .padding(Look.space3)
        .modifier(Paper())
      }
    }
    .frame(maxWidth: 1000, alignment: .leading)
    .frame(maxWidth: .infinity, alignment: .leading)
    .task(id: Asked(asked: asked, version: model.desk.version)) {
      let read = try? await model.rules.readReview(asked)
      if !Task.isCancelled, let read { now = read }
    }
  }

  private func leave() { (model.review, model.doing) = (nil, .list) }

  private func pick(_ key: String, _ isOn: Bool) {
    model.review?.picks.removeAll { $0.key == key }
    model.review?.picks.append(Rules.ReviewPick(key: key, isOn: isOn))
  }
}

private struct ReviewRow: View {
  let line: Rules.ReviewLine
  let kind: Rules.ReviewKind
  let pick: (Bool) -> Void

  var body: some View {
    let chosen = Binding {
      line.isOn
    } set: {
      pick($0)
    }
    HStack(alignment: .top, spacing: Look.space3) {
      if kind == .tick { Toggle(line.name, isOn: chosen).toggleStyle(.checkbox).labelsHidden() }
      Text(line.code).font(.system(size: Look.textXs, weight: .bold)).frame(width: 60, alignment: .leading)
      VStack(alignment: .leading, spacing: 2) {
        Text(line.name).bold()
        if !line.says.isEmpty { Hint(line.says) }
        if !line.scores.isEmpty { Hint(line.scores) }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      switch kind {
      case .tick: Hint(line.yes)
      case .keep:
        Picker(line.name, selection: chosen) {
          Text(line.no).tag(false)
          Text(line.yes).tag(true)
        }
        .pickerStyle(.segmented)
        .labelsHidden()
        .fixedSize()
      case .choice: choice(chosen)
      }
    }
  }

  private func choice(_ chosen: Binding<Bool>) -> some View {
    Picker(line.name, selection: chosen) {
      VStack(alignment: .leading, spacing: 1) {
        Text(line.no).bold()
        Hint(line.mine)
      }
      .tag(false)
      VStack(alignment: .leading, spacing: 1) {
        Text(line.yes).bold()
        ForEach(line.theirs, id: \.self) { Hint($0) }
      }
      .tag(true)
    }
    .pickerStyle(.radioGroup)
    .labelsHidden()
    .frame(maxWidth: 460, alignment: .leading)
  }
}
