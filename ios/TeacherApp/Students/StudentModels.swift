import Foundation

/// What `StudentsReader.cards` answers: one student's card and their row in the lists. Every word and level in it is
/// the data layer's own.
struct StudentCard: Decodable, Identifiable, Equatable {
  struct Pill: Decodable, Equatable {
    let text: String
    let level: Int
  }
  struct Level: Decodable, Equatable {
    let word: String
    let bars: Int
    let level: Int
  }
  struct Piece: Decodable, Equatable, Identifiable {
    let aid: String, title: String, text: String
    let level: Int
    /// Complete or Incomplete, which has no level of its own; the pill takes the colour of the level beside it.
    let mark: String?
    var id: String { aid }
    var tint: Int { mark == "complete" ? 3 : mark == "incomplete" ? 1 : level }
  }
  struct ToGrade: Decodable, Equatable, Identifiable {
    let aid: String, title: String, line: String
    let grade: Bool, missing: Bool
    var id: String { aid }
  }
  struct Draft: Decodable, Equatable, Identifiable {
    let aid: String, title: String, grade: String
    var id: String { aid }
  }

  let id: String, name: String, first: String, initials: String, pronouns: String, search: String
  let badges: [String]
  let missing: Int
  let gradePills: [Pill]
  let level: Level?
  let pieceCount: Int
  let pieces: [Piece]
  let toGrade: [ToGrade]
  let drafts: [Draft]
}

struct StudentsList: Decodable, Equatable {
  struct PhotoLine: Decodable, Equatable, Identifiable {
    let cid: String, text: String
    var id: String { cid }
  }

  let students: [StudentCard]
  let photoLines: [PhotoLine]
  let photoMore: Int
}

/// A Return on a card that asks first.
struct ReturnQuestion: Decodable, Equatable {
  let count: Int
  let question: String, message: String, button: String
}

/// What `StudentsReader.profile` answers.
struct StudentProfile: Decodable, Equatable {
  struct Said: Decodable, Equatable, Identifiable {
    let label: String, text: String
    var chip: Bool?
    var id: String { label + text }
  }
  struct Follow: Decodable, Equatable {
    struct Item: Decodable, Equatable, Identifiable {
      let id: String, kind: String, kindLabel: String, text: String, date: String
    }
    struct Kind: Decodable, Equatable, Identifiable {
      let key: String, label: String
      var id: String { key }
    }
    let items: [Item]
    let summary: String
    let resolved: Bool
    let kinds: [Kind]
  }
  struct Observation: Decodable, Equatable, Identifiable {
    let id: String, sid: String, kind: String, kindLabel: String, text: String, when: String, withText: String
    let `private`: String, context: String, assessment: String, competency: String, quoted: String
    let tags: [String]
    let follow: Follow
    let open: Bool
  }
  struct Reflection: Decodable, Equatable {
    struct Row: Decodable, Equatable, Identifiable {
      let title: String, when: String
      let qa: [Said]
      var id: String { title + when }
    }
    let answered: [Row]
    let notAnswered: [String]
  }
  struct Work: Decodable, Equatable, Identifiable {
    let aid: String, title: String, status: String, text: String, date: String, category: String
    let level: Int
    var id: String { aid }
  }
  struct Evidence: Decodable, Equatable, Identifiable {
    let title: String, date: String, shortDate: String, word: String, dot: String
    let score: Double
    let level: Int
    var id: String { title + date }
  }
  struct Insight: Decodable, Equatable {
    let kind: String, text: String
  }
  struct Section: Decodable, Equatable, Identifiable {
    let id: String, name: String, text: String
    let level: Int
    let recent: [Evidence]
    let insight: Insight?
    let nowLabel, now, next: String
  }
  struct Group: Decodable, Equatable, Identifiable {
    let name: String, note: String, text: String
    let level: Int
    let sections: [Section]
    var id: String { name + (sections.first?.id ?? "") }
  }

  let id: String, name: String, first: String, initials: String, pronouns: String, say: String
  let designations: [String], badges: [String], languages: [String]
  let flagged: Bool
  let concerns: Int
  let learnsBest: String, note: String, goalWhen: String, aboutWhen: String
  let goal: [Said], about: [Said]
  let observations: [Observation]
  let reflections: Reflection?
  let work: [Work]
  let missing: Int
  let competencies: [Group]
}
