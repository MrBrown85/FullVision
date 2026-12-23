import Foundation
import TeacherKit

/// What the class's columns can be filtered by.
struct FilterLists: Equatable, Identifiable {
  /// The same whatever is in them: a change shows in the panel that is open.
  let id = 0
  let categories: [Door.Category]
  let competencies: Door.ClassCompetencies
  let modules: [Door.Module]
}

/// The filters on the page, and Show while the pointer rests on it. What a filter leaves is the page rules' to say
/// (model/filters.ts), when the sheet is read with it.
extension GradebookModel {
  func filterLists(_ desk: Desk) async -> FilterLists? {
    guard let classId = desk.classId, let categories = try? await desk.door.readCategories(classId),
      let competencies = try? await desk.door.readCompetencies(classId),
      let modules = try? await desk.door.readModules(classId)
    else { return nil }
    return FilterLists(categories: categories, competencies: competencies, modules: modules)
  }

  /// A filter in the panel is on. Who is shown by name is not one of its filters.
  var hasFilters: Bool {
    guard let filters = choices?.filters else { return false }
    return !(filters.categories.isEmpty && filters.competencies.isEmpty && filters.modules.isEmpty)
  }

  /// Turns the panel's filters off. The students shown by name stay.
  func clearFilters() { filter(categories: [], competencies: [], modules: []) }

  /// Only these students, by name: Show Only This Student. None is everyone again.
  func narrow(to students: [Door.StudentId]) { filter(students: students) }

  /// The pointer has come to rest on one of Show's choices, or left it. What it would hide dims, after
  /// a moment, so moving across them doesn't flash the grid. The one that is on hides nothing more.
  func rest(on show: Rules.Show?) {
    resting?.cancel()
    preview = .all
    guard let show, show != sheet?.show else { return }
    resting = Task { [weak self] in
      try? await Task.sleep(for: .milliseconds(120))
      if !Task.isCancelled { self?.preview = show }
    }
  }
}

extension Rules.SheetMark {
  /// It has this kind of work waiting. All is every kind, and none.
  func waits(for show: Rules.Show) -> Bool {
    switch show {
    case .all: true
    case .toGrade: waiting.toGrade
    case .toReturn: waiting.draft
    case .questions: waiting.asked != nil
    }
  }
}
