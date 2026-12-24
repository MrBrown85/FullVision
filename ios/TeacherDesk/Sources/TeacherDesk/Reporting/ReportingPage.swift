import SwiftUI
import TeacherKit

private typealias Labels = Rules.ReportingLabels

/// Reporting: Write Comments, and Print Reports, which is still today's (app/ReportingPage.tsx).
struct ReportingPage: View {
  let desk: Desk
  let classId: Door.ClassId
  @State private var model: WriteCommentsModel

  init(desk: Desk, classId: Door.ClassId) {
    (self.desk, self.classId) = (desk, classId)
    _model = State(initialValue: WriteCommentsModel(desk, classId))
  }

  var body: some View {
    if model.page?.hasCourses == true {
      NotBuilt(name: Labels.severalCourses, url: model.today)
    } else {
      VStack(spacing: 0) {
        OfflineLine()
        bar
        if desk.isPrintingReports {
          NotBuilt(name: Labels.printReports, url: model.today)
        } else {
          comments
        }
      }
      .reads(model.asked) { try await model.read() }
      .foregroundStyle(Look.text)
      .focusedSceneValue(model)
      // Another visit opens on now's report again.
      .onDisappear { Task { try? await desk.door.showReport(classId, report: nil) } }
    }
  }

  private var bar: some View {
    Wrapping(across: Look.space3, down: Look.space2, fillsLast: true) {
      Picker(Labels.tabs, selection: Bindable(desk).isPrintingReports) {
        Text(Labels.writeComments).tag(false)
        Text(Labels.printReports).tag(true)
      }
      .pickerStyle(.segmented)
      .labelsHidden()
      .fixedSize()
      if !desk.isPrintingReports, let page = model.page {
        Picker(
          Labels.report,
          selection: Binding {
            page.report
          } set: { report in
            Task { try? await desk.door.showReport(classId, report: report) }
          }
        ) {
          ForEach(page.reports, id: \.number) { Text($0.name).tag($0.number) }
        }
        .labelsHidden()
        .fixedSize()
        .help(Labels.reportTip)
        if let ready = page.ready {
          HStack(spacing: Look.space2) {
            ProgressView(value: ready.ready, total: max(ready.all, 1)).frame(width: 90)
              .accessibilityLabel(Labels.studentsReady)
            Text(ready.words).font(.system(size: Look.textSm)).foregroundStyle(ready.isAll ? Look.score3 : Look.text2)
          }
          .fixedSize()
        }
        TextLink(Rules.ClassSettingsLabels.openInToday, model.today)
      }
    }
    .frame(minHeight: 26)
    .padding(.horizontal, Look.space3)
    .padding(.vertical, 10)
    .background(Look.surface)
    .overlay(alignment: .bottom) { Look.dividerMedium.frame(height: 0.5) }
  }

  @ViewBuilder private var comments: some View {
    if let page = model.page {
      if let shown = page.shown {
        ScrollView { StudentCommentPart(shown: shown, model: model).padding(Look.space4) }
          .focusable()
          .focusEffectDisabled()
          .onKeyPress(.downArrow) { model.step(to: shown.below, orPrint: true) }
          .onKeyPress(.upArrow) { model.step(to: shown.above) }
      } else {
        nothing(page.empty).frame(maxHeight: .infinity)
      }
    } else {
      ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
    }
  }

  private func nothing(_ empty: Rules.NothingToRead) -> some View {
    NothingToShow(title: empty.title, hint: empty.hint, tryAgain: empty.canTryAgain ? { model.tryAgain() } : nil)
  }
}

/// One student's comment for one report, to read.
private struct StudentCommentPart: View {
  let shown: Rules.CommentStudent
  let model: WriteCommentsModel

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space4) {
      HStack(spacing: Look.space3) {
        StudentPicture(student: shown.student)
        Text(shown.student.name)
          .font(.system(size: Look.textXl, weight: .bold)).accessibilityAddTraits(.isHeader)
          .accessibilityHeading(.h1)
        HStack(spacing: 0) {
          Text(shown.facts.map { "\($0) · " }.joined()).foregroundStyle(Look.text2)
          Button(Labels.studentDashboard) { model.desk.place = .student(shown.student.id) }
            .buttonStyle(.plain)
            .foregroundStyle(Look.link)
        }
        .font(.system(size: Look.textBase))
      }
      if let card = model.card { comment(card) }
    }
    .frame(maxWidth: 860, alignment: .leading)
    .frame(maxWidth: .infinity)
  }

  private func comment(_ card: Rules.CommentOnCard) -> some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      HStack(spacing: Look.space3) {
        Text(Labels.teacherComment).font(.system(size: Look.textMd, weight: .semibold)).accessibilityAddTraits(
          .isHeader)
        Spacer(minLength: 0)
        if !card.tabs.isEmpty {
          Picker(
            Labels.report,
            selection: Binding {
              card.chosen
            } set: {
              model.tab = $0
            }
          ) {
            ForEach(card.tabs) { Text($0.name).tag($0.id) }
          }
          .pickerStyle(.segmented)
          .labelsHidden()
          .fixedSize()
        }
        if !card.approved.isEmpty {
          Chip(words: card.approved, ink: Look.score3Text, fill: Look.score3Bg).help(Labels.approvedTip)
        }
      }
      if !card.earlier.isEmpty { Text(card.earlier).foregroundStyle(Look.text2) }
      if card.earlier.isEmpty { own }
      ForEach(card.paragraphs.indices, id: \.self) {
        Text(card.paragraphs[$0])
          .font(.system(size: Look.textMd))
          .lineSpacing(4)
          .textSelection(.enabled)
          .fixedSize(horizontal: false, vertical: true)
      }
      if !model.copies.isEmpty { foot }
    }
    .font(.system(size: Look.textBase))
    .padding(Look.space5)
    .frame(maxWidth: .infinity, alignment: .leading)
    .modifier(Paper())
    .spoken(model.isCopied ? Labels.copied : nil)
  }

  /// This report's own comment, or why there is none to read. It is written in today's FullVision.
  @ViewBuilder private var own: some View {
    if !model.words.isEmpty {
      Text(model.words)
        .font(.system(size: Look.textMd))
        .lineSpacing(4)
        .textSelection(.enabled)
        .fixedSize(horizontal: false, vertical: true)
    } else if shown.comment.text == nil, let empty = model.page?.empty {
      NothingToShow(title: empty.title, hint: empty.hint, tryAgain: empty.canTryAgain ? { model.tryAgain() } : nil)
    } else {
      NothingToShow(title: Labels.noComment)
    }
  }

  private var foot: some View {
    let count = model.copies.count
    return HStack {
      Text("\(count.formatted()) \(count == 1 ? "character" : "characters")").font(.system(size: Look.textSm))
        .foregroundStyle(Look.text2)
      Spacer()
      Button(
        model.isCopied ? Labels.copied : Labels.copy, systemImage: model.isCopied ? "checkmark" : "doc.on.doc"
      ) { model.copy() }
      .keyboardShortcut("c", modifiers: [.command, .shift])
      .help(Labels.copyTip)
    }
  }
}
