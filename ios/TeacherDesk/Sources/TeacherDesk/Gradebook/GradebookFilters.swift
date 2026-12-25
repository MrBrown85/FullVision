import Foundation
import TeacherKit

/// The filters on the page, and Show while the pointer rests on it. What a filter leaves is the page rules' to say
/// (model/filters.ts), when the sheet is read with it.
extension GradebookModel {
  /// Reads what the panel lists, ahead of its opening and again at each change.
  func readLists() async {
    if let now = await filterLists(), now != lists { lists = now }
  }

  private func filterLists() async -> Rules.FilterLists? {
    guard let classId = desk.classId, let categories = try? await desk.door.readCategories(classId),
      let competencies = try? await desk.door.readCompetencies(classId),
      let modules = try? await desk.door.readModules(classId)
    else { return nil }
    return Rules.FilterLists(categories: categories, modules: modules, competencies: competencies)
  }

  /// A chip for each filter that is on (model/filters.ts, `chips`). With none on there is nothing to ask.
  func chips(for filters: Rules.Filters) async -> [Rules.Chip] {
    let hasOnly = !(filters.students.isEmpty && filters.assessments.isEmpty)
    guard hasFilters || hasOnly, let has = await filterLists() else { return [] }
    return (try? await desk.door.rules.chips(filters, has: has)) ?? []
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

  /// The pointer or the keyboard has come to rest on one of Show's choices, or left it. What it would hide dims, after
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
