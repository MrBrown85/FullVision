import SwiftUI
import TeacherKit
import UniformTypeIdentifiers

private typealias Labels = Rules.QuizzesLabels

/// The open question (web/making/QuestionEditor.tsx).
struct QuizQuestionEditor: View {
  let question: Rules.QuestionEdit
  let row: Rules.MakerRow
  let assessmentId: Door.AssessmentId?
  let maker: QuizMaker
  @State private var isAddingPicture = false

  var body: some View {
    let hasPicture = question.picture != nil || isAddingPicture
    QuizOpenCard(label: "Question \(Int(question.number))", maker: maker) {
      HStack(spacing: Look.space4) {
        Text("Question \(Int(question.number))").fontWeight(.semibold)
        kind
        Spacer(minLength: 0)
        HStack(spacing: Look.space2) {
          if !hasPicture {
            QuizAct(words: Labels.addPicture, symbol: "photo") { isAddingPicture = true }
              .lands(maker.asks(.addPicture)) { isAddingPicture = true }
          }
          QuizRowMenu(row: row, maker: maker)
        }
      }
      QuizField(label: Labels.question, problem: question.problem(.prompt)) {
        FormText(
          label: Labels.question, saved: question.prompt, lines: 2...8, most: Int(question.most.prompt), startsIn: true
        ) { maker.did(.prompt, $0) }
      }
      if hasPicture {
        QuizPictureEdit(question: question, assessmentId: assessmentId, maker: maker) {
          isAddingPicture = false
          if question.picture != nil { maker.did(.pictureRemove) }
          maker.land(on: .addPicture)
        }
      }
      QuizKindEdit(question: question, maker: maker)
      if question.takesExplanation {
        QuizField(label: Labels.explanation) {
          FormText(
            label: Labels.explanation, saved: question.explanation, lines: 1...4, most: Int(question.most.explanation)
          ) { maker.did(.explanation, $0) }
        }
      }
      FormNote(problem: question.problem(.competency))
      FormNote(problem: question.problem(.points))
    } foot: {
      foot
    }
  }

  /// It can't change once the question is answered.
  @ViewBuilder private var kind: some View {
    if question.isLocked {
      Text(question.kindName)
      Label(Labels.locked, systemImage: "lock").labelStyle(.titleAndIcon)
        .font(.system(size: Look.textXs, weight: .semibold))
        .padding(.horizontal, 6).padding(.vertical, 1)
        .background(Look.surface2, in: .rect(cornerRadius: 6))
    } else {
      Picker(
        Labels.questionType,
        selection: Binding {
          question.kind.rawValue
        } set: {
          maker.did(.kind, $0)
        }
      ) { ForEach(maker.shown?.kinds ?? [], id: \.id) { Text($0.name).tag($0.id) } }
      .labelsHidden()
      .fixedSize()
    }
  }

  /// Its competency, and what it is worth.
  private var foot: some View {
    Wrapping(across: Look.space4, down: Look.space2) {
      Picker(
        Labels.competency,
        selection: Binding {
          question.competency
        } set: {
          maker.did(.competency, $0)
        }
      ) { ForEach(question.competencies, id: \.id) { Text($0.name).tag($0.id) } }
      .labelsHidden()
      .frame(maxWidth: 260)
      if question.mayBeByLevel {
        QuizChoose(
          label: Labels.assessedBy, choices: [("", Labels.points), ("on", Labels.level)],
          chosen: question.isByLevel ? "on" : "", isShort: true
        ) { maker.did(.byLevel, $0) }
      }
      if !question.isByLevel {
        HStack(spacing: Look.space2) {
          Text(Labels.points)
          FormText(label: Labels.points, saved: question.points) { maker.did(.points, $0) }
            .labelsHidden().textFieldStyle(.roundedBorder).multilineTextAlignment(.center).frame(width: 56)
          Stepper(Labels.points) {
            maker.did(.pointsStep, "1")
          } onDecrement: {
            if !question.isLeastPoints { maker.did(.pointsStep, "-1") }
          }
          .labelsHidden()
        }
      }
    }
  }
}

extension Rules.QuestionEdit {
  func problem(_ field: Rules.MadeField) -> String { problems.first { $0.field == field }?.words ?? "" }
}

/// The picture on a question, or a place to paste, drop or choose one (web/making/PictureEdit.tsx).
private struct QuizPictureEdit: View {
  let question: Rules.QuestionEdit
  let assessmentId: Door.AssessmentId?
  let maker: QuizMaker
  let cancel: () -> Void
  @State private var isPicking = false
  @FocusState private var isIn: Bool

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      if let picture = question.picture {
        QuizPicture(
          classId: maker.form.classId, assessmentId: assessmentId, id: picture.id, description: picture.description)
        QuizField(
          label: Labels.description, isGroup: true, problem: picture.isNeeded ? Labels.descriptionNeeded : "",
          isWanted: true
        ) {
          FormText(
            label: Labels.description, saved: picture.description, lines: 2...5, most: Int(question.most.description),
            startsIn: picture.description.isEmpty
          ) { maker.did(.pictureWords, $0) }
          .id(picture.id)
        }
      } else {
        Text(Labels.dropPicture)
      }
      HStack(spacing: Look.space3) {
        Button(question.picture == nil ? Labels.choosePicture : Labels.replacePicture, systemImage: "photo") {
          isPicking = true
        }
        .disabled(maker.isBusy)
        Button(
          question.picture == nil ? Labels.cancelPicture : Labels.removePicture, systemImage: "xmark", action: cancel)
        if maker.isBusy { ProgressView().controlSize(.small) }
      }
      FormNote(problem: maker.refused).spoken(maker.refused.isEmpty ? nil : maker.refused)
    }
    .padding(Look.space3)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background {
      RoundedRectangle(cornerRadius: QuizCorner.box)
        .strokeBorder(Look.border, style: .init(lineWidth: 1.5, dash: [4.5, 3]))
    }
    .contentShape(.rect)
    .focusable()
    .focused($isIn)
    .focusEffectDisabled()
    .onAppear { if question.picture == nil { isIn = true } }
    .onPasteCommand(of: [.fileURL, .image], perform: paste)
    .dropDestination(for: QuizDropped.self) { dropped, _ in
      guard let one = dropped.first else { return false }
      switch one {
      case .file(let file): maker.take(file)
      case .picture(let data): maker.take(data)
      }
      return true
    }
    .fileImporter(isPresented: $isPicking, allowedContentTypes: QuizPictureFile.kinds) {
      if case .success(let file) = $0 { maker.take(file) }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.addPicture)
  }

  private func paste(_ found: [NSItemProvider]) {
    let board = NSPasteboard.general
    if let file = (board.readObjects(forClasses: [NSURL.self]) as? [URL])?.first(where: \.isFileURL) {
      return maker.take(file)
    }
    // A screenshot is a TIFF or a PNG on the clipboard.
    if let png = board.data(forType: .png) { return maker.take(png) }
    if let tiff = board.data(forType: .tiff), let drawn = NSBitmapImageRep(data: tiff),
      let png = drawn.representation(using: .png, properties: [:])
    {
      maker.take(png)
    }
  }
}

/// A file from the Finder, or a picture from another app.
private enum QuizDropped: Transferable {
  case file(URL), picture(Data)

  static var transferRepresentation: some TransferRepresentation {
    ProxyRepresentation { (file: URL) in QuizDropped.file(file) }
    DataRepresentation(importedContentType: .image) { QuizDropped.picture($0) }
  }
}
