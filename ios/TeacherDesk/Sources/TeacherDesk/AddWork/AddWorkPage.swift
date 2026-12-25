import SwiftUI
import TeacherKit

private typealias Labels = Rules.AddWorkLabels

/// Add Work for the Class: a pile put on the students of one assessment, each file on the one it is named for, then added
/// with one button (features/add-work/web/AddWork.tsx). It has the whole window.
struct AddWorkPage: View {
  let assessmentId: Door.AssessmentId
  @Environment(Desk.self) private var desk
  @State private var room = CGSize.zero

  var body: some View {
    ZStack {
      if let model = desk.work, model.assessmentId == assessmentId, let shown = model.shown {
        AddWorkBody(shown: shown, model: model, room: room)
      } else {
        ProgressView()
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .onGeometryChange(for: CGSize.self) {
      $0.size
    } action: {
      room = $0
    }
    .task(id: desk.version) { await desk.work?.read() }
    .onAppear { desk.isListAway = true }
    .onDisappear { desk.isListAway = false }
  }
}

private struct AddWorkBody: View {
  let shown: Rules.AddWorkShown
  @Bindable var model: AddWorkModel
  let room: CGSize
  @Environment(Desk.self) private var desk

  var body: some View {
    ZStack {
      // It stays under Split the Scan, so both lists are where they were when that closes.
      under
        .opacity(shown.scan == nil ? 1 : 0)
        .disabled(shown.scan != nil)
        .accessibilityHidden(shown.scan != nil)
      if let scan = shown.scan { SplitScan(scan: scan, model: model) }
    }
    .talks(model.talking)
    .box(item: $model.viewed) { PagesView(viewed: $0, model: model) }
    .grades($model.grader) { grader in Task { await grader.finish() } }
    .asks(
      model.leaving?.title ?? "",
      isPresented: Binding {
        model.leaving != nil
      } set: {
        if !$0, let asked = model.leaving { model.answer(asked, false) }
      }, presenting: model.leaving
    ) { asked in
      Button(Labels.leave, role: .destructive) { model.answer(asked, true) }
      Button(asked.no, role: .cancel) { model.answer(asked, false) }
    } message: {
      Text($0.message)
    }
    .onExitCommand {
      if shown.scan == nil { desk.backFromWork() } else { Task { _ = await model.leaveScan() } }
    }
  }

  private var under: some View {
    VStack(spacing: 0) {
      AddWorkHead(shown: shown, model: model)
      Look.dividerHeavy.frame(height: 0.5)
      if let done = shown.page.done {
        WorkDone(done: done, model: model)
      } else if let nobody = shown.page.nobody {
        NothingToShow(
          title: nobody.title, hint: nobody.hint, tryAgain: nobody.canTryAgain ? { model.lookAgain() } : nil
        )
        .frame(maxHeight: .infinity)
      } else {
        stage
      }
    }
  }

  private var isGrid: Bool { shown.layout == .grid }

  @ViewBuilder private var stage: some View {
    // Too narrow for both side by side, or in Grid, the files are over the students, and the two scroll as one.
    let isStacked = isGrid || room.width < 1000
    Group {
      if isStacked {
        ScrollView {
          VStack(spacing: 0) {
            WorkTray(shown: shown, model: model, isGrid: isGrid, height: nil)
            Look.dividerHeavy.frame(height: 0.5)
            students
          }
        }
      } else {
        HStack(spacing: 0) {
          GeometryReader { room in
            ScrollView { WorkTray(shown: shown, model: model, isGrid: false, height: room.size.height) }
          }
          .frame(width: 340)
          Look.dividerHeavy.frame(width: 0.5)
          ScrollView { students }
        }
      }
    }
    .disabled(shown.isRunning)
    .onDrop(of: WorkDrop.types, delegate: WorkDrop(row: nil, model: model))
    foot
  }

  private var students: some View {
    VStack(alignment: .leading, spacing: 0) {
      if shown.page.isWorkMissing {
        HStack(spacing: Look.space3) {
          Text(Labels.workNotRead).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
          Button(Labels.tryAgain) { model.lookAgain() }
        }
        .padding(.horizontal, Look.space4)
        .padding(.vertical, Look.space3)
      }
      if let two = shown.page.twoClasses { TwoClassesStrip(two: two, shown: shown, model: model) }
      WorkRows(shown: shown, model: model)
    }
    .background(Look.surface)
  }

  private var foot: some View {
    VStack(alignment: .leading, spacing: 0) {
      Look.dividerHeavy.frame(height: 0.5)
      VStack(alignment: .leading, spacing: Look.space2) {
        if !shown.page.after.isEmpty, !shown.isRunning {
          HStack(spacing: Look.space3) {
            Text(shown.page.after).fontWeight(.semibold).fixedSize(horizontal: false, vertical: true)
            if let again = shown.page.tryAgain { Button(Labels.tryAgain) { model.addAgain() }.disabled(again.isOff) }
          }
        }
        HStack(spacing: Look.space4) {
          Text(shown.page.counts).fontWeight(.semibold)
          Text(Labels.notYet).foregroundStyle(Look.text2)
        }
      }
      .font(.system(size: Look.textSm))
      .padding(.horizontal, Look.space4)
      .padding(.vertical, 10)
    }
    .background(Look.bg)
    .spoken(shown.page.after.isEmpty ? shown.page.counts : shown.page.after)
  }
}

/// The top: the way back, what this is for, and the one button that adds it all.
private struct AddWorkHead: View {
  let shown: Rules.AddWorkShown
  let model: AddWorkModel
  @Environment(Desk.self) private var desk

  var body: some View {
    let page = shown.page
    HStack(spacing: Look.space3) {
      WorkBack { desk.backFromWork() }.disabled(shown.isRunning)
      WorkTitles(title: Labels.addWork, about: page.about)
      Spacer(minLength: Look.space2)
      if let done = page.done {
        ForEach(done.grade, id: \.classId) { grade in Button(grade.words) { model.grade(grade) } }
        Button(Labels.done) { desk.backFromWork() }.buttonStyle(.main).keyboardShortcut(.defaultAction)
      } else {
        Segments(
          Labels.layout,
          selection: Binding {
            shown.layout
          } set: { layout in
            model.act { try await $0.addWorkLayout(layout) }
          }
        ) {
          Text(Labels.column).tag(Rules.Layout.column)
          Text(Labels.grid).tag(Rules.Layout.grid)
        }
        .labelsHidden().fixedSize()
        Button(Labels.cancel) { desk.backFromWork() }.disabled(shown.isRunning)
        if page.nobody == nil {
          Button(page.button.words) { model.add() }
            .buttonStyle(.main)
            .disabled(page.button.isOff || shown.isRunning)
            .spoken(page.button.isOff ? page.button.words : nil)
        }
      }
    }
    .padding(.horizontal, Look.space4)
    .padding(.vertical, Look.space3)
    .frame(minHeight: 68)
    .background(Look.surface)
  }
}

/// The arrow at the top left, to the page underneath.
struct WorkBack: View {
  var words = Labels.back
  let press: () -> Void
  @State private var isOver = false

  var body: some View {
    Button(action: press) {
      Image(systemName: "chevron.left").font(.system(size: 12, weight: .semibold))
        .frame(width: Look.controlH, height: Look.controlH)
        .background(isOver ? Look.controlFillHover : Look.segTrack, in: .circle)
        .contentShape(.circle)
    }
    .buttonStyle(.bare)
    .onHover { isOver = $0 }
    .help(words)
    .accessibilityLabel(words)
  }
}

/// The name of what is on top, and what it is for (web/Header.module.css).
struct WorkTitles: View {
  let title: String
  let about: String

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      Text(title).font(.system(size: 17, weight: .bold)).accessibilityAddTraits(.isHeader)
      Text(about).font(.system(size: Look.textXs)).foregroundStyle(Look.text3).lineLimit(1)
    }
  }
}

/// A button that stays pressed: solid blue while it is on, outlined while it is not.
struct PressedToggle: ToggleStyle {
  func makeBody(configuration: Configuration) -> some View {
    Button {
      configuration.isOn.toggle()
    } label: {
      configuration.label
    }
    .buttonStyle(DeskButton(kind: configuration.isOn ? .main : .outline))
    .accessibilityRepresentation { Toggle(isOn: configuration.$isOn) { configuration.label }.toggleStyle(.button) }
  }
}

/// This Pile Has Two Classes, over the students. It is here only when another class has the same assessment.
private struct TwoClassesStrip: View {
  let two: Rules.TwoClasses
  let shown: Rules.AddWorkShown
  let model: AddWorkModel
  @State private var picked: Door.ClassId?

  private var other: Door.ClassId? { two.others.first { $0.classId == picked }?.classId ?? two.others.first?.classId }

  var body: some View {
    let words = shown.twoSaid.isEmpty ? two.words : shown.twoSaid
    HStack(spacing: Look.space3) {
      Toggle(
        Labels.twoClasses,
        isOn: Binding {
          two.isOn
        } set: { isOn in
          model.act { [other] in try await $0.secondClassPressed(isOn ? other : nil) }
        }
      )
      .toggleStyle(.houseSwitch)
      .fontWeight(.semibold)
      .disabled(shown.isRunning || shown.isTwoReading)
      .fixedSize()
      if !two.isOn, two.others.count > 1 {
        HousePicker(
          Labels.otherClass,
          selection: Binding {
            other
          } set: {
            picked = $0
          }
        ) { ForEach(two.others, id: \.classId) { Text($0.className).tag(Optional($0.classId)) } }
        .labelsHidden().fixedSize()
      }
      Text(words).foregroundStyle(Look.text2).fixedSize(horizontal: false, vertical: true).spoken(words)
      Spacer(minLength: 0)
    }
    .font(.system(size: Look.textSm))
    .padding(.horizontal, Look.space4)
    .padding(.vertical, Look.space3)
    .overlay(alignment: .bottom) { Look.dividerHeavy.frame(height: 0.5) }
  }
}

/// Once everything is added: who is still Not In, each to set to On Paper or leave.
private struct WorkDone: View {
  let done: Rules.Done
  let model: AddWorkModel
  @FocusState private var at: String?

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: Look.space1) {
        Text(done.title).font(.system(size: Look.textXl, weight: .bold)).accessibilityAddTraits(.isHeader)
          .spoken(done.title)
        ForEach(done.lines, id: \.self) { Text($0).foregroundStyle(Look.text2).spoken($0) }
        if !done.stillTitle.isEmpty {
          Text(done.stillTitle).font(.system(size: Look.textMd, weight: .bold)).accessibilityAddTraits(.isHeader)
            .padding(.top, Look.space5)
        }
        VStack(spacing: 0) { ForEach(done.still, id: \.key, content: student) }
      }
      .frame(maxWidth: 640, alignment: .leading)
      .padding(.horizontal, Look.space4)
      .padding(.vertical, Look.space6)
      .frame(maxWidth: .infinity)
    }
    .frame(maxHeight: .infinity)
  }

  private func student(_ one: Rules.StillNotIn) -> some View {
    HStack(spacing: Look.space2) {
      Text(one.className.isEmpty ? one.name : "\(one.name) · \(one.className)").font(
        .system(size: Look.textBase, weight: .semibold))
      Spacer(minLength: 0)
      if let paper = one.paper {
        Text(paper == .saved ? Labels.isOnPaper : Labels.saving).font(.system(size: Look.textSm)).foregroundStyle(
          Look.text3)
      } else {
        Button(Labels.onPaper) { press(.now, one) }.focused($at, equals: one.key)
          .accessibilityLabel("\(Labels.onPaper), \(one.name)")
        Button(Labels.leaveNotIn) { press(.leave, one) }.accessibilityLabel("\(Labels.leaveNotIn), \(one.name)")
      }
    }
    .frame(minHeight: 48)
    .overlay(alignment: .bottom) { Look.dividerSubtle.frame(height: 1) }
  }

  /// The keyboard goes to the next student.
  private func press(_ does: Rules.PaperDoes, _ one: Rules.StillNotIn) {
    let place = done.still.firstIndex { $0.key == one.key } ?? 0
    at = done.still.dropFirst(place + 1).first { $0.paper == nil }?.key
    model.act { try await $0.paperDid(does, studentId: one.studentId) }
  }
}
