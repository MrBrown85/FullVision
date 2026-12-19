import FullVisionKit
import SwiftUI

/// Add Work for the Class (teacher/add-work-class.ts): every student of the assessment, what waits to be added for each
/// and what is in already; and the ways to fill them, Split a Scan and a photo of each student's pages. Nothing is added
/// until Add Work for N Students.
struct ClassWorkView: View {
  enum Step: Hashable { case pieces, check, walk, one(String), added }

  let work: AddWork
  /// Files shared into FullVision, until the teacher says whose they are.
  let shared: [Data]
  let assessment: String
  let grade: ([String]) -> Void
  @Environment(\.dismiss) private var dismiss
  @State private var path: [Step] = []
  @State private var splitting: PageSource?
  @State private var leaving = false
  @State private var sharedUsed = false

  private var isWaiting: Bool { work.isWaiting || (!shared.isEmpty && !sharedUsed) }

  var body: some View {
    Group {
      if let sheet = work.sheet, work.reading == nil || sheet.scan != nil || !sheet.rows.isEmpty {
        if let reading = work.reading, sheet.waiting == 0 {
          ReadingView(words: reading)
        } else if !shared.isEmpty, !sharedUsed {
          sharedChoice(sheet)
        } else {
          StudentList(work: work, onlyWaiting: false, added: finish) { waysIn(sheet) }
        }
      } else {
        ProgressView()
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .background(Color.page)
    .navigationTitle(work.sheet?.title ?? "Add Work")
    .navigationBarTitleDisplayMode(.inline)
    .toolbar {
      ToolbarItem(placement: .cancellationAction) {
        Button(isWaiting ? "Cancel" : "Done") { if isWaiting { leaving = true } else { leave() } }
          .disabled(work.adding != nil)
          .confirmationDialog(asking, isPresented: $leaving, titleVisibility: .visible) {
            Button("Leave", role: .destructive, action: leave)
            Button("Stay", role: .cancel) {}
          } message: {
            Text(whatWaits)
          }
      }
    }
    .interactiveDismissDisabled(isWaiting)
    .pageSource($splitting) { await split($0, straightening: $1) }
    .navigationDestination(for: Step.self) { screen($0) }
  }
}

/// The scan being read: "Reading Page 3 of 56…".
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
