import TeacherKit

/// What the toolbar, the class list and the page round the cards show of the page. A card or a folder pressed changes none
/// of it, so none of them is drawn again for that.
struct WorkTools: Equatable {
  let view: Door.AssignView
  let asked: Rules.WorkAsked
  /// Who every card is for. '' for the whole class.
  let student: String
  let sections: [Rules.Section]
  let show: Rules.WorkShowBar?
  let filters: [Rules.FilterOn]
  let categories: [Rules.FilterCategory]
  let hasFilters: Bool
  let hasDeleted: Bool
  let hasOthers: Bool
  let mayMake: Bool
  let mayMakeQuiz: Bool

  init(_ page: Rules.WorkPage) {
    var asked = Rules.WorkAsked.nothing
    (asked.search, asked.isUngradedOnly) = (page.asked.search, page.asked.isUngradedOnly)
    (asked.show, asked.student) = (page.asked.show, page.asked.student)
    self.asked = asked
    (view, student, sections) = (page.view, page.student, page.sections)
    (show, filters, categories) = (page.list.show, page.list.filters, page.categories)
    (hasFilters, hasDeleted, hasOthers) = (page.hasFilters, page.hasDeleted, page.hasOthers)
    (mayMake, mayMakeQuiz) = (page.list.mayMake, page.list.mayMakeQuiz)
  }

  /// Expand All and Collapse All, which a press does change.
  struct Folds: Equatable {
    var mayExpand = false
    var mayCollapse = false
  }
}
