import SwiftUI
import TeacherKit

private typealias Labels = Rules.NewAssessmentLabels

/// The form that makes an assessment, over the page it was opened from (features/new-assessment/web/NewAssessment.tsx).
struct NewAssessmentSheet: View {
  @Bindable var model: NewAssessmentModel
  @Environment(Desk.self) private var desk
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    let shown = model.shown
    VStack(spacing: 0) {
      HStack(alignment: .firstTextBaseline, spacing: Look.space3) {
        Text(Labels.newAssessment).font(.system(size: Look.textXl, weight: .bold)).accessibilityAddTraits(.isHeader)
        Text(shown.className).foregroundStyle(Look.text2).lineLimit(1)
        Spacer(minLength: 0)
      }
      .padding(Look.space4)
      Divider()
      if shown.isFilledIn || (shown.isAllowed && shown.readiness == .ready) {
        Form {
          AssessmentDetails(model: model)
          AssessmentScoring(model: model)
          if shown.hasCompetencies { AssessmentCompetencies(model: model) }
        }
        .formStyle(.grouped)
      } else {
        notReady.frame(maxHeight: .infinity)
      }
      Divider()
      foot.padding(Look.space4)
    }
    .frame(width: 680, height: 660)
    .task(id: desk.version) { model.settle() }
    .onChange(of: model.isDone) { dismiss() }
    .alert(Labels.discardTitle, isPresented: $model.isAskingDiscard) {
      Button(Labels.discard, role: .destructive) { model.discard() }
      Button(Labels.keepEditing, role: .cancel) {}
    } message: {
      Text(shown.discard)
    }
    .spoken(shown.gone.isEmpty ? nil : shown.gone)
  }

  @ViewBuilder private var notReady: some View {
    let shown = model.shown
    if !shown.isAllowed {
      NothingToShow(title: Labels.notAllowed)
    } else if shown.readiness == .failed {
      NothingToShow(title: Shared.classFailed, hint: shown.problem.isEmpty ? Shared.classFailedWhy : shown.problem) {
        Task { try? await desk.door.trySavingAgain() }
      }
    } else {
      ProgressView().frame(maxWidth: .infinity)
    }
  }

  /// Always in view, whatever is scrolled.
  private var foot: some View {
    let (shown, problem) = (model.shown, model.problem(at: .form))
    return VStack(alignment: .leading, spacing: Look.space2) {
      if !shown.gone.isEmpty { Text(shown.gone).foregroundStyle(Look.noticeText) }
      if !problem.isEmpty { Text(problem).foregroundStyle(Look.danger).spoken(problem) }
      HStack(spacing: Look.space2) {
        VStack(alignment: .leading, spacing: 2) {
          TextLink(Labels.moreOptions, model.classId.today("/assignments", ["new": "1"]))
          Text(shown.needsCategory ? Labels.needsCategory : Labels.startsAgain).foregroundStyle(Look.text2)
        }
        Spacer(minLength: 0)
        Button(Shared.cancel, role: .cancel) { model.cancel() }.keyboardShortcut(.cancelAction)
        // ⌘Return, as on the web: Return alone is a new line in the description.
        Button(Labels.create) { model.create() }
          .buttonStyle(.borderedProminent)
          .keyboardShortcut(.return)
      }
    }
    .font(.system(size: Look.textSm))
    .fixedSize(horizontal: false, vertical: true)
  }
}

/// What is wrong with a part of the form, or a line about it.
struct FormNote: View {
  var problem = ""
  var hint = ""

  var body: some View {
    if !problem.isEmpty {
      Text(problem).font(.callout).foregroundStyle(Look.danger).spoken(problem)
    } else if !hint.isEmpty {
      Text(hint).font(.callout).foregroundStyle(Look.text2)
    }
  }
}

/// What it is, where it goes and when.
private struct AssessmentDetails: View {
  @Bindable var model: NewAssessmentModel
  @FocusState private var isInTitle: Bool

  var body: some View {
    let shown = model.shown
    Section {
      VStack(alignment: .leading, spacing: Look.space1) {
        TextField(Labels.title, text: $model.draft.title, prompt: Text(Labels.titleExample).foregroundStyle(Look.text3))
          .focused($isInTitle)
          .onChange(of: model.draft.title) { model.touched(.title) }
        FormNote(problem: model.problem(at: .title))
      }
      VStack(alignment: .leading, spacing: Look.space1) {
        TextField(Labels.description, text: $model.draft.description, axis: .vertical).lineLimit(2...6)
        FormNote(hint: shown.studentsSee ? Labels.studentsRead : "")
      }
      VStack(alignment: .leading, spacing: Look.space1) {
        Picker(Labels.category, selection: $model.draft.categoryId) {
          Text(shown.categories.isEmpty ? Labels.noCategory : Labels.chooseCategory).tag(Door.CategoryId?.none)
          ForEach(shown.categories) { Text($0.name).tag(Optional($0.id)) }
        }
        .onChange(of: model.draft.categoryId) { model.touched(.category) }
        FormNote(problem: model.problem(at: .category))
        if shown.isWhole, shown.categories.isEmpty {
          HStack(spacing: Look.space1) {
            Text(Labels.noCategories).foregroundStyle(Look.text2)
            TextLink(Labels.addCategories, Today.classSettings(model.classId, tab: "grading"))
          }
          .font(.callout)
        }
      }
      Picker(Labels.module, selection: $model.draft.moduleId) {
        Text(Labels.noModule).tag(Door.ModuleId?.none)
        ForEach(shown.modules) { Text($0.name).tag(Optional($0.id)) }
      }
      VStack(alignment: .leading, spacing: Look.space1) {
        DayPicker(label: Labels.assigned, day: $model.draft.assigned, starts: "")
        FormNote(hint: shown.seen)
      }
      VStack(alignment: .leading, spacing: Look.space1) {
        DayPicker(label: Labels.due, day: $model.draft.due, starts: model.draft.assigned)
        FormNote(hint: shown.isDueEarly ? Labels.dueEarly : "")
      }
    }
    .onAppear { isInTitle = true }
    .onChange(of: model.problem(at: .title)) { if !model.problem(at: .title).isEmpty { isInTitle = true } }
  }
}

/// A day that can be left out. The rules keep one as "2026-12-23", and '' for none.
struct DayPicker: View {
  let label: String
  @Binding var day: String
  /// The day it starts on when one is added. '' for today.
  let starts: String

  private static let days: DateFormatter = {
    let days = DateFormatter()
    (days.calendar, days.locale) = (Calendar(identifier: .gregorian), Locale(identifier: "en_US_POSIX"))
    days.dateFormat = "yyyy-MM-dd"
    return days
  }()

  var body: some View {
    LabeledContent(label) {
      if let date = Self.days.date(from: day) {
        HStack(spacing: Look.space2) {
          DatePicker(
            label,
            selection: Binding {
              date
            } set: {
              day = Self.days.string(from: $0)
            }, displayedComponents: .date
          )
          .labelsHidden()
          Button {
            day = ""
          } label: {
            Image(systemName: "xmark.circle.fill").foregroundStyle(Look.text3)
          }
          .buttonStyle(.plain)
          .accessibilityLabel("\(Rules.ObservationsLabels.remove) \(label)")
        }
      } else {
        Button(Rules.ObservationsLabels.none) { day = starts.isEmpty ? Self.days.string(from: .now) : starts }
          .accessibilityLabel("\(label): \(Rules.ObservationsLabels.none)")
      }
    }
  }
}
