import FullVisionKit
import SwiftUI
import TeacherKit

/// Add Work for the Class: every student of the assessment, what waits to be added for each
/// and what is in already, and Split a Scan. Nothing is added until Add Work for N Students.
struct ClassWorkView: View {
  enum Step: Hashable { case pieces, check, walk(String) }

  let work: AddWork
  let assessment: String
  @Binding var path: NavigationPath
  let grade: ([String]) -> Void
  @Environment(\.dismiss) private var dismiss
  @State private var splitting: PageSource?
  @State private var leaving = false

  var body: some View {
    Group {
      if let sheet = work.sheet {
        if let reading = work.reading {
          ReadingView(words: reading)
        } else if let done = sheet.shown.page.done {
          AddedView(work: work, done: done, grade: grade) { path.append(Step.pieces) }
        } else {
          StudentList(work: work, page: sheet.shown.page) { waysIn(sheet.shown.page) }
        }
      } else {
        LoadingScreen("Loading Students", lines: .teacher)
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .background(Color.page)
    .navigationTitle(work.sheet?.title ?? "Add Work")
    .navigationBarTitleDisplayMode(.inline)
    .toolbar { ToolbarItem(placement: .cancellationAction) { close } }
    .interactiveDismissDisabled(work.isWaiting)
    .pageSource($splitting) { files, straightening in await split(files, straightening: straightening) }
    .navigationDestination(for: Step.self) { step in
      switch step {
      case .pieces: PiecesView(work: work) { path.append(Step.check) }
      case .check: check
      case .walk(let first): OneStudentView(assessment: assessment, start: first, walks: true) { _ in }
      }
    }
    .onChange(of: work.sheet?.shown.page.done == nil) {
      if work.sheet?.shown.page.done != nil { path = NavigationPath() }
    }
  }

  private func split(_ files: [Data], straightening: Bool) async {
    await work.split(files, straightening: straightening)
    if work.refused == nil, work.hasScan { path.append(Step.pieces) }
  }

  /// Split a Scan and Add Work for the N Not In, or whose the shared files are.
  @ViewBuilder private func waysIn(_ page: Rules.AddWorkPage) -> some View {
    if !work.shared.isEmpty {
      Section {
        Button {
          Task { await split(work.shared, straightening: true) }
        } label: {
          Line("Split a Scan", "scissors")
        }
      } header: {
        Text("Everyone’s Pages in One File").foregroundStyle(Color.ink2)
      }
    } else {
      Section {
        if work.hasScan {
          Button {
            path.append(Step.pieces)
          } label: {
            Line("Back to the Pieces", "scissors")
          }
        } else {
          Menu {
            PageSourceItems { splitting = $0 }
          } label: {
            Line("Split a Scan", "scissors").frame(maxWidth: .infinity, alignment: .leading)
          }
        }
        let notIn = page.rows.filter { $0.paper == .offered }
        if let first = notIn.first {
          Button {
            path.append(Step.walk(first.studentId.rawValue))
          } label: {
            Line("Add Work for the \(notIn.count) Not In", "camera")
          }
        }
      }
    }
  }

  @ViewBuilder private var check: some View {
    if let sheet = work.sheet {
      StudentList(work: work, page: sheet.check ?? sheet.shown.page, isCheck: true) {
        if !sheet.unnamed.isEmpty { Section { Text(sheet.unnamed) } }
      }
      .navigationTitle("Add Work")
      .navigationBarBackButtonHidden(work.adding != nil)
    }
  }

  private var close: some View {
    Button(work.isWaiting ? "Cancel" : "Done") { if work.isWaiting { leaving = true } else { leave() } }
      .disabled(work.adding != nil)
      .confirmationDialog("Leave without adding?", isPresented: $leaving, titleVisibility: .visible) {
        Button("Leave", role: .destructive, action: leave)
        Button("Stay", role: .cancel) {}
      } message: {
        Text(work.loses)
      }
  }

  private func leave() {
    work.close()
    dismiss()
  }
}

/// Pages being read: "Reading Page 3 of 56…".
struct ReadingView: View {
  let words: String

  var body: some View {
    VStack(spacing: 16) {
      ProgressView()
      Text(words).monospacedDigit().accessibilityAddTraits(.updatesFrequently)
    }
    .foregroundStyle(Color.ink)
  }
}

/// After Add Work: how many were added, who is still not in, and Grade in Scan Order.
private struct AddedView: View {
  let work: AddWork
  let done: Rules.Done
  let grade: ([String]) -> Void
  let pieces: () -> Void

  var body: some View {
    List {
      Section {
        Line(done.title, "checkmark.circle.fill").font(.title3.bold()).foregroundStyle(Color.ink)
        ForEach(done.lines, id: \.self) { Text($0) }
        ForEach(done.grade, id: \.words) { order in
          Button {
            grade(order.studentIds.map(\.rawValue))
          } label: {
            Line(order.words, "checkmark.rectangle.stack")
          }
        }
        if work.hasScan {
          Button(action: pieces) {
            Line("Back to the Pieces", "scissors")
            Text(work.loses).font(.subheadline)
          }
        }
      }
      if !done.still.isEmpty {
        Section {
          ForEach(done.still, id: \.studentId) { row in
            VStack(alignment: .leading, spacing: 8) {
              Text(row.name).font(.headline)
              if let paper = row.paper {
                Text(paper == .saved ? Rules.AddWorkLabels.isOnPaper : Rules.AddWorkLabels.saving).font(.subheadline)
              } else {
                Flow {
                  Button("On Paper") { Task { await work.markOnPaper(row.studentId) } }
                  Button("Leave Not In") { Task { await work.leave(row.studentId) } }
                }
                .buttonStyle(.bordered).tint(.actionOnTint)
              }
            }
            .accessibilityElement(children: .contain)
            .accessibilityLabel(row.name)
          }
        } header: {
          Text(done.stillTitle).foregroundStyle(Color.ink2)
        }
      }
    }
    .scrollContentBackground(.hidden)
  }
}

/// A list row's icon and words. Apple's audit reads a Label in a list row as clipped.
private struct Line: View {
  let text: String
  let icon: String
  init(_ text: String, _ icon: String) { (self.text, self.icon) = (text, icon) }

  var body: some View {
    HStack(spacing: 12) {
      Image(systemName: icon).accessibilityHidden(true)
      Text(text)
    }
  }
}
