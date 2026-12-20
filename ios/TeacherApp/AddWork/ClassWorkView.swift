import FullVisionKit
import SwiftUI

/// Add Work for the Class (teacher/add-work-class.ts): every student of the assessment, what waits to be added for each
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
        } else if sheet.done {
          AddedView(work: work, sheet: sheet, grade: grade) { path.append(Step.pieces) }
        } else {
          StudentList(work: work, sheet: sheet) { waysIn(sheet) }
        }
      } else {
        ProgressView()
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
    .onChange(of: work.sheet?.done) { if work.sheet?.done == true { path = NavigationPath() } }
  }

  private func split(_ files: [Data], straightening: Bool) async {
    await work.split(files, straightening: straightening)
    if work.refused == nil, work.hasScan { path.append(Step.pieces) }
  }

  /// Split a Scan and Add Work for the N Not In, or whose the shared files are.
  @ViewBuilder private func waysIn(_ sheet: Waiting) -> some View {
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
        if let first = sheet.rows.first(where: { $0.had == "none" && $0.pieces.isEmpty && !$0.onPaper }) {
          Button {
            path.append(Step.walk(first.id))
          } label: {
            Line("Add Work for the \(sheet.notIn) Not In", "camera")
          }
        }
      }
    }
  }

  @ViewBuilder private var check: some View {
    if let sheet = work.sheet {
      StudentList(work: work, sheet: sheet, onlyWaiting: true) {
        if let unnamed = sheet.scan?.unnamed, unnamed > 0 {
          Section {
            Text("\(unnamed) \(unnamed == 1 ? "piece has" : "pieces have") no name yet. They stay on the scan.")
          }
        }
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
        Text(work.whatWaits)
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
  let sheet: Waiting
  let grade: ([String]) -> Void
  let pieces: () -> Void
  @State private var leftNotIn: Set<String> = []

  var body: some View {
    let still = sheet.rows.filter { $0.had == "none" && !leftNotIn.contains($0.id) }
    List {
      Section {
        Line(title, "checkmark.circle.fill").font(.title3.bold()).foregroundStyle(Color.ink)
        if sheet.added > 0, sheet.onPaper > 0 { Text("\(sheet.onPaper) set to Handed in on paper") }
        if !sheet.said.isEmpty { Message(text: sheet.said) }
        if !sheet.scanOrder.isEmpty {
          Button {
            grade(sheet.scanOrder)
          } label: {
            Line("Grade in Scan Order", "checkmark.rectangle.stack")
          }
        }
        if let left = sheet.scan?.pieces.count, left > 0 {
          Button(action: pieces) {
            Line("Back to the Pieces", "scissors")
            Text("\(left) \(left == 1 ? "piece" : "pieces") left on the scan.").font(.subheadline)
          }
        }
      }
      if !still.isEmpty {
        Section {
          ForEach(still) { row in
            VStack(alignment: .leading, spacing: 8) {
              Text(row.name).font(.headline)
              Flow {
                Button("On Paper") { Task { await work.markOnPaper(row.id) } }
                Button("Leave Not In") { _ = withAnimation { leftNotIn.insert(row.id) } }
              }
              .buttonStyle(.bordered).tint(.actionOnTint)
            }
            .accessibilityElement(children: .contain)
            .accessibilityLabel(row.name)
          }
        } header: {
          Text("Still Not In (\(still.count))").foregroundStyle(Color.ink2)
        }
      }
    }
    .scrollContentBackground(.hidden)
  }

  private var title: String {
    func students(_ n: Int) -> String { n == 1 ? "1 Student" : "\(n) Students" }
    return sheet.added > 0 || sheet.onPaper == 0
      ? "Added Work for \(students(sheet.added))" : "Set \(students(sheet.onPaper)) to Handed In on Paper"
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
