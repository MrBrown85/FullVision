import SwiftUI
import TeacherKit

private typealias Labels = Rules.AssignmentsLabels

/// + on a student's row with nothing in: files, or in Demo Mode a link, to attach as their work
/// (web/grading/AttachWork.tsx).
struct AttachWork: View {
  let block: Rules.WorkBlock
  let id: Door.AssessmentId
  let model: AssignmentsModel
  @State private var isOver = false
  @State private var isChoosing = false
  @State private var isLinking = false
  @State private var isBusy = false

  private var cell: Door.Cell { model.cell(id, block.studentId) }

  var body: some View {
    let name = "\(isBusy ? "Adding work" : "Attach Work") for \(block.called)"
    let isBlue = isOver || isLinking
    Menu {
      Button(Labels.imageOrPdf, systemImage: "photo") { isChoosing = true }
      if model.grading[id]?.takesLinks == true { Button(Labels.link, systemImage: "link") { isLinking = true } }
    } label: {
      Image(systemName: "plus")
        .font(.system(size: Look.textLg, weight: .semibold))
        .foregroundStyle(isBlue ? Look.link : Look.text2)
        .frame(width: 28, height: 28)
        .background {
          RoundedRectangle(cornerRadius: Look.radiusSm).strokeBorder(
            isBlue ? Look.active : Look.border, style: StrokeStyle(lineWidth: 1, dash: isBlue ? [] : [3, 3]))
        }
        .contentShape(.rect)
    }
    .menuStyle(.button).buttonStyle(.plain).menuIndicator(.hidden).fixedSize()
    .disabled(isBusy)
    .onHover { isOver = $0 }
    .help(name)
    .accessibilityLabel(name)
    .fileImporter(isPresented: $isChoosing, allowedContentTypes: GraderFiles.takes, allowsMultipleSelection: true) {
      if case .success(let files) = $0 { put(files) }
    }
    .popover(isPresented: $isLinking, arrowEdge: .bottom) {
      LinkForm(called: block.called) { [cell, model] address, name in
        await model.attach(address, named: name, to: cell)
      }
    }
  }

  private func put(_ files: [URL]) {
    guard !isBusy, !files.isEmpty else { return }
    isBusy = true
    Task {
      await model.attach(files, to: cell)
      isBusy = false
    }
  }
}

extension AssignmentsModel {
  /// Why one couldn't go in is said on the page.
  func attach(_ files: [URL], to cell: Door.Cell) async {
    let problem = await GraderFiles.add(files, for: cell, desk.door, desk.resources)
    if !problem.isEmpty {
      tell(Rules.WorkTold.of(words: problem, lasts: 6000, change: nil, isReturn: false))
    }
  }

  /// '' once it is in, or why it isn't.
  func attach(_ address: String, named name: String, to cell: Door.Cell) async -> String {
    (try? await desk.door.addWorkLink(cell, address: address, name: name)) ?? ""
  }
}

/// A web address and an optional name. Escape, Cancel and a press anywhere else close it (web/grading/LinkForm.tsx).
private struct LinkForm: View {
  let called: String
  let add: (String, String) async -> String
  @State private var address = ""
  @State private var name = ""
  @State private var problem = ""
  @State private var isBusy = false
  @FocusState private var isAtAddress: Bool
  @Environment(\.dismiss) private var dismiss

  /// The most letters a name takes.
  private static let longest = 200

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      TextField(Labels.webAddress, text: $address, prompt: Text(Labels.pasteAddress)).focused($isAtAddress)
      TextField(Labels.linkName, text: $name)
        .onChange(of: name) { was, now in name = now.fitted(in: Self.longest, over: was) }
      if !problem.isEmpty { Text(problem).foregroundStyle(Look.danger).spoken(problem) }
      HStack(spacing: Look.space2) {
        Spacer(minLength: 0)
        Button(Rules.SharedLabels.cancel, role: .cancel) { dismiss() }.keyboardShortcut(.cancelAction)
        Button(Labels.addLink, action: submit).keyboardShortcut(.defaultAction)
      }
    }
    .textFieldStyle(.roundedBorder)
    .font(.system(size: Look.textSm))
    .padding(Look.space3)
    .frame(width: 280)
    .onAppear { isAtAddress = true }
    .accessibilityElement(children: .contain)
    .accessibilityLabel("Attach a Link for \(called)")
  }

  private func submit() {
    guard !isBusy else { return }
    isBusy = true
    Task {
      problem = await add(address, name)
      isBusy = false
      if problem.isEmpty { dismiss() } else { isAtAddress = true }
    }
  }
}
