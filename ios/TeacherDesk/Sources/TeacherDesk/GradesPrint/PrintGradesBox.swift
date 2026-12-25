import SwiftUI
import TeacherKit

/// Print Grades: what to print, beside a picture of each page as it will come out.
struct PrintGradesBox: View {
  @Environment(Desk.self) private var desk
  @Environment(\.printPanel) private var printPanel
  @Environment(\.shutsBox) private var dismiss
  @Bindable var model: PrintGradesModel

  private typealias Labels = Rules.GradesPrintLabels

  var body: some View {
    PrintLook(title: Labels.printGrades, about: model.box?.className ?? "") {
      picture
    } settings: {
      if let choices = Binding($model.choices), let box = model.box { PrintSettings(choices: choices, box: box) }
    } said: {
      Text(model.box?.summary ?? "")
      if model.hasFailed {
        Text("\(Shared.classFailed). \(Shared.classFailedWhy)").foregroundStyle(Look.danger).spoken(Shared.classFailed)
      }
    } buttons: {
      buttons
    }
    .task(id: Asked(version: desk.version, choices: model.choices)) {
      if !model.isPrinting { await model.read(desk) }
    }
  }

  private struct Asked: Equatable {
    let version: Int
    let choices: Rules.PrintChoices?
  }

  @ViewBuilder private var picture: some View {
    if let paper = model.paper, let box = model.box, !box.pages.isEmpty {
      PaperShown(paper: paper)
        .frame(
          width: PrintGradesModel.pictureHeight * box.paper.width / box.paper.height,
          height: PrintGradesModel.pictureHeight
        )
        .shaded(Look.shadowPanel)
        .accessibilityHidden(true)
    }
    PageTurns(
      words: pages.indices.contains(model.page) ? pages[model.page].at : Labels.nothingToPrint, at: model.page,
      count: pages.count, previous: Labels.previousPage, next: Labels.nextPage
    ) { page in Task { await model.turn(to: page) } }
  }

  private var pages: [Rules.PrintedPage] { model.box?.pages ?? [] }

  @ViewBuilder private var buttons: some View {
    Button(Shared.cancel, role: .cancel) { dismiss() }.keyboardShortcut(.cancelAction)
    Button(model.box?.print ?? Labels.printGrades) {
      Task { if await model.print(desk, in: printPanel) { dismiss() } }
    }
    .keyboardShortcut(.defaultAction)
    .disabled(pages.isEmpty || model.paper == nil || model.isPrinting)
  }
}
