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
    VStack(spacing: 0) {
      HStack(alignment: .firstTextBaseline, spacing: Look.space3) {
        Text(Labels.printGrades).font(.system(size: Look.textXl, weight: .bold)).accessibilityAddTraits(.isHeader)
        Text(model.box?.className ?? "").foregroundStyle(.secondary)
        Spacer()
      }
      .padding(Look.space4)
      Divider()
      HStack(spacing: 0) {
        picture.frame(width: 340).frame(maxHeight: .infinity).background(Look.bg)
        Divider()
        if let choices = Binding($model.choices), let box = model.box {
          PrintSettings(choices: choices, box: box)
        } else {
          Color.clear
        }
      }
      Divider()
      foot.padding(Look.space4)
    }
    .frame(width: 800, height: 600)
    .task(id: Asked(version: desk.version, choices: model.choices)) {
      if !model.isPrinting { await model.read(desk) }
    }
  }

  private struct Asked: Equatable {
    let version: Int
    let choices: Rules.PrintChoices?
  }

  private var picture: some View {
    VStack(spacing: Look.space3) {
      if let paper = model.paper, let box = model.box, !box.pages.isEmpty {
        PaperShown(paper: paper)
          .frame(
            width: PrintGradesModel.pictureHeight * box.paper.width / box.paper.height,
            height: PrintGradesModel.pictureHeight
          )
          .shadow(color: .black.opacity(0.2), radius: 6, y: 2)
          .accessibilityHidden(true)
      }
      HStack(spacing: Look.space3) {
        arrow("chevron.left", Labels.previousPage, to: model.page - 1)
        Text(pages.indices.contains(model.page) ? pages[model.page].at : Labels.nothingToPrint).monospacedDigit()
        arrow("chevron.right", Labels.nextPage, to: model.page + 1)
      }
    }
  }

  private var pages: [Rules.PrintedPage] { model.box?.pages ?? [] }

  private func arrow(_ symbol: String, _ name: String, to page: Int) -> some View {
    Button(name, systemImage: symbol) { Task { await model.turn(to: page) } }
      .labelStyle(.iconOnly)
      .help(name)
      .disabled(!pages.indices.contains(page))
  }

  private var foot: some View {
    HStack {
      Text(model.box?.summary ?? "").foregroundStyle(.secondary)
      if model.hasFailed {
        Text("\(Shared.classFailed). \(Shared.classFailedWhy)").font(.callout).foregroundStyle(Look.danger)
          .spoken(Shared.classFailed)
      }
      Spacer()
      Button(Shared.cancel, role: .cancel) { dismiss() }.keyboardShortcut(.cancelAction)
      Button(model.box?.print ?? Labels.printGrades) {
        Task { if await model.print(desk, in: printPanel) { dismiss() } }
      }
      .keyboardShortcut(.defaultAction)
      .disabled(pages.isEmpty || model.paper == nil || model.isPrinting)
    }
  }
}
