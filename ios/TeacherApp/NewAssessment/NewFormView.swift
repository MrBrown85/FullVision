import FullVisionKit
import SwiftUI
import TeacherKit

private typealias Labels = Rules.NewAssessmentLabels

/// New Assessment on the phone: the web's form (features/new-assessment), as Apple's own forms look. A sheet over the
/// Grade tab. It is also where a draft is finished and assigned.
struct NewFormView: View {
  /// A draft to finish. '' for a new one.
  var draft = ""
  /// It was saved.
  let saved: () -> Void
  @Environment(Teacher.self) private var teacher
  @Environment(\.dismiss) private var dismiss
  @State private var form: NewForm?
  @State private var isLeaving = false

  var body: some View {
    NavigationStack {
      Group {
        if let form {
          if form.shown.isAllowed, form.shown.readiness == .ready || form.shown.isFilledIn {
            parts(form)
          } else {
            notReady(form.shown)
          }
        } else {
          ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
        }
      }
      .background(Color.page)
      .navigationTitle(draft.isEmpty ? Labels.newAssessment : Labels.editAssessment)
      .navigationBarTitleDisplayMode(.inline)
      .toolbar { bar }
    }
    .interactiveDismissDisabled(form?.isEmpty == false)
    .task {
      guard form == nil else { return }
      guard let opened = await NewForm.open(teacher, draft: draft) else { return dismiss() }
      form = opened
      await opened.look()
    }
    .onChange(of: teacher.version) { form?.settle() }
    .onChange(of: form?.isDone) {
      guard form?.isDone == true else { return }
      saved()
      dismiss()
    }
  }

  private func parts(_ form: NewForm) -> some View {
    ScrollViewReader { scroll in
      Form {
        FormDetails(form: form).id("title")
        FormScoring(form: form).id("scoring")
        FormCompetencies(form: form).id("competencies")
        FormStudents(form: form).id("students")
        if let work = form.shown.work { FormWork(work: work, form: form).id("close") }
        if let handouts = form.shown.handouts { FormHandouts(handouts: handouts, form: form).id("handouts") }
        if let classes = form.shown.classes { FormClasses(classes: classes, form: form) }
      }
      .id(form.round)
      .scrollDismissesKeyboard(.immediately)
      // A list or switch used while a box has the keyboard: the page would go back up to that box after.
      .onScrollPhaseChange { _, phase in if phase == .interacting { endTyping() } }
      .safeAreaInset(edge: .bottom) { foot(form) }
      // What stopped the save comes into view.
      .onChange(of: form.shown.stopWords) {
        let at = ["category": "title", "points": "scoring", "rubric": "scoring", "each": "scoring"]
        withAnimation { scroll.scrollTo(at[form.shown.stopAt] ?? form.shown.stopAt, anchor: .top) }
      }
    }
    .sheet(item: Bindable(form.talking).asked) { TalkSheet(asked: $0, talking: form.talking) }
  }

  /// Always in view: what it counts toward, what stopped it, and the button that makes it.
  private func foot(_ form: NewForm) -> some View {
    let shown = form.shown
    return VStack(spacing: 8) {
      Group {
        if !shown.stopWords.isEmpty {
          Text(shown.stopWords).foregroundStyle(Color.missing).fontWeight(.medium)
        } else if !shown.gone.isEmpty {
          Text(shown.gone)
        } else if !shown.said.isEmpty {
          Text(shown.said)
        } else {
          Text("\(Text(shown.countsStrong).bold()) \(shown.countsRest)").foregroundStyle(Color.ink2)
        }
      }
      .font(.footnote).multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
      BigButton(main(shown).words, systemImage: "checkmark", prominent: true, busy: form.isSaving) {
        Task { await form.save(main(shown).way) }
      }
    }
    .padding(.horizontal, 16).padding(.vertical, 10)
    .background(.bar)
  }

  private func main(_ shown: Rules.FormShown) -> (words: String, way: Rules.SaveAs) {
    if !shown.isEdit { return (Labels.create, .create) }
    return shown.isDraft ? (Labels.assign, .assign) : (Labels.save, .save)
  }

  @ToolbarContentBuilder private var bar: some ToolbarContent {
    ToolbarItem(placement: .cancellationAction) {
      Button("Cancel") { if form?.isEmpty == false { isLeaving = true } else { leave() } }
        .confirmationDialog(form?.shown.discardTitle ?? "", isPresented: $isLeaving, titleVisibility: .visible) {
          Button(Labels.discard, role: .destructive) { leave() }
          Button(Labels.keepEditing, role: .cancel) {}
        } message: {
          Text(form?.shown.discardWords ?? "")
        }
    }
    if let form, form.shown.isAllowed {
      ToolbarItem(placement: .primaryAction) {
        Menu("More", systemImage: "ellipsis") {
          if form.shown.isEdit {
            Button(Labels.save, systemImage: "square.and.arrow.down") { Task { await form.save(.save) } }
          } else {
            Button(Labels.asDraft, systemImage: "square.and.arrow.down") { Task { await form.save(.draft) } }
            Button(Labels.another, systemImage: "plus.square.on.square") { Task { await form.save(.another) } }
          }
        }
        .disabled(form.isSaving)
      }
    }
  }

  @ViewBuilder private func notReady(_ shown: Rules.FormShown) -> some View {
    if !shown.isAllowed {
      ContentUnavailableView(Labels.notAllowed, systemImage: "lock")
    } else if shown.readiness == .failed {
      ContentUnavailableView {
        Label(shown.problem.isEmpty ? Labels.notWhole : shown.problem, systemImage: "wifi.exclamationmark")
      } actions: {
        Button("Try Again") { Task { await teacher.refresh() } }.buttonStyle(.bordered)
      }
    } else {
      ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
    }
  }

  private func leave() {
    Task { await form?.drop() }
    dismiss()
  }
}

/// Lets go of the keyboard, whichever box has it.
@MainActor func endTyping() {
  UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil)
}
