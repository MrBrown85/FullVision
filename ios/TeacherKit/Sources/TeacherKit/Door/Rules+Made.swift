// Made from features/*/model by scripts/door-swift.mjs. Never edit it: change the rule, then run the script.
// swift-format-ignore-file

/// What the door gives, by the name a rule knows it by.
extension Rules {
  public typealias Assessment = Door.Assessment
  public typealias Category = Door.Category
  public typealias CategoryId = Door.CategoryId
  public typealias CellShown = Door.CellShown
  public typealias CellWaiting = Door.CellWaiting
  public typealias ClassId = Door.ClassId
  public typealias Column = Door.Column
  public typealias CompetencyId = Door.CompetencyId
  public typealias ModuleId = Door.ModuleId
  public typealias Overall = Door.Overall
  public typealias PointsShown = Door.PointsShown
  public typealias RowShown = Door.RowShown
  public typealias RubricColumns = Door.RubricColumns
  public typealias Shown = Door.Shown
  public typealias Student = Door.Student
  public typealias StudentId = Door.StudentId
}

extension Rules {
  public struct Choices: Codable, Hashable, Sendable {
    public let view: View
    public let order: RowOrder
    public let search: String
    public let filters: Filters
    public let show: Show
    public init(view: View, order: RowOrder, search: String, filters: Filters, show: Show) {
      self.view = view
      self.order = order
      self.search = search
      self.filters = filters
      self.show = show
    }
  }

  public struct EmptyPage: Decodable, Hashable, Sendable {
    public let text: String
    public let wayOut: WayOut?
  }

  public struct Filters: Codable, Hashable, Sendable {
    public let categories: [CategoryId]
    public let competencies: [CompetencyId]
    public let modules: [ModuleId]
    public let students: [StudentId]
    public init(categories: [CategoryId], competencies: [CompetencyId], modules: [ModuleId], students: [StudentId]) {
      self.categories = categories
      self.competencies = competencies
      self.modules = modules
      self.students = students
    }
  }

  public struct KeyEntry: Decodable, Hashable, Sendable {
    public enum Mark: String, Codable, CaseIterable, Sendable {
      case level1
      case level2
      case level3
      case level4
      case missing
      case excused
      case late
      case separate
      case none
      case draft
      case toGrade
      case photos
      case asked
    }
    public let mark: Mark
    public let name: String
  }

  public struct Measured: Codable, Hashable, Sendable {
    public let longestName: Double
    public let longestTitle: Double
    public let gridWidth: Double
    public let isShort: Bool
    public let isTall: Bool
    public let namesKept: Double?
    public let titlesKept: Double?
    public init(longestName: Double, longestTitle: Double, gridWidth: Double, isShort: Bool, isTall: Bool, namesKept: Double?, titlesKept: Double?) {
      self.longestName = longestName
      self.longestTitle = longestTitle
      self.gridWidth = gridWidth
      self.isShort = isShort
      self.isTall = isTall
      self.namesKept = namesKept
      self.titlesKept = titlesKept
    }
  }

  public struct Place: Codable, Hashable, Sendable {
    public let row: Double
    public let column: Double
    public init(row: Double, column: Double) {
      self.row = row
      self.column = column
    }
  }

  public enum RowOrder: String, Codable, CaseIterable, Sendable {
    case lastUp
    case lastDown
    case firstUp
    case firstDown
    case overallLow
    case overallHigh
  }

  public struct Sheet: Decodable, Hashable, Sendable {
    public let pieces: [SheetPiece]
    public let rows: [SheetRow]
    public let classOverall: Shown
    public let newestFirst: Bool
    public let rubrics: RubricColumns
    public let hasRubrics: Bool
    public let show: Show
    public let shows: [SheetShow]
    public let sorts: Sorts
    public let key: [KeyEntry]
    public let empty: EmptyPage?
  }

  public struct SheetColumn: Decodable, Hashable, Sendable {
    public let key: String
    public let row: Column?
    public let left: Double
    public let width: Double
    public let startsGroup: Bool
    public let isAlt: Bool
    public let average: [String]
    public let averageLevel: Double
  }

  public struct SheetMark: Decodable, Hashable, Sendable {
    public let shown: CellShown
    public let waiting: CellWaiting
  }

  public struct SheetPiece: Decodable, Hashable, Sendable {
    public let assessment: Assessment
    public let line: String
    public let needs: String
    public let needsTip: String
    public let category: Category?
    public let badges: [String]
    public let columns: [SheetColumn]
    public let width: Double
  }

  public struct SheetRow: Decodable, Hashable, Sendable {
    public let student: Student
    public let overall: Overall
    public let waits: [Show]
    public let marks: [SheetMark]
    public let scores: [SheetScore]
  }

  public struct SheetScore: Decodable, Hashable, Sendable {
    public let level: RowShown?
    public let points: PointsShown?
    public let tip: String
    public let spoken: String
  }

  public struct SheetShow: Decodable, Hashable, Sendable, Identifiable {
    public let id: Show
    public let name: String
    public let count: Double?
    public let tip: String
    public let next: Show
  }

  public enum Show: String, Codable, CaseIterable, Sendable {
    case all
    case toGrade
    case toReturn
    case questions
  }

  public struct ShowChoice: Decodable, Hashable, Sendable, Identifiable {
    public let id: Show
    public let name: String
    public let count: Double?
    public let tip: String
  }

  public struct Sizes: Decodable, Hashable, Sendable {
    public let names: Double
    public let titles: Double
    public let titleRoom: Double
    public let row: Double
    public let edge: Double
  }

  public struct SortButton: Decodable, Hashable, Sendable {
    public let order: String
    public let tip: String
  }

  public struct Sorts: Decodable, Hashable, Sendable {
    public let student: SortButton
    public let nextName: RowOrder
    public let overallTip: String
    public let nextOverall: RowOrder
  }

  public struct Stepped: Decodable, Hashable, Sendable {
    public let place: Place?
    public let leaves: Bool
  }

  public enum View: String, Codable, CaseIterable, Sendable {
    case scores
    case competencies
  }

  public enum WayOut: String, Codable, CaseIterable, Sendable {
    case addStudents
    case clearFilters
    case clearSearch
    case showAllStudents
  }

  public enum GradebookLabels {
    public static let scores = "Scores"
    public static let competencies = "Competencies"
    public static let viewMode = "View Mode"
    public static let search = "Search…"
    public static let searchStudents = "Search Students"
    public static let clearSearch = "Clear Search"
    public static let show = "Show"
    public static let newAssessment = "+ New Assessment"
    public static let newestFirst = "Newest First"
    public static let newestFirstTip = "Put the latest assessments on the left"
    public static let student = "Student"
    public static let overall = "Overall"
    public static let classAverage = "Class Average"
    public static let rubricColumns = "Rubric Columns"
    public static let rubricsByCompetency = "Rubrics by Competency"
    public static let rubricsByCriterion = "Rubrics by Criterion"
    public static let addStudents = "Add Students"
    public static let clearFilters = "Clear Filters"
    public static let showAllStudents = "Show All Students"
    public static let key = "Key"
  }
}

/// Every rule a screen asks for, by its own name. What each does is said there.
extension Rules {
  public func firstChoices() async throws -> Choices { try await ask("firstChoices") }
  public func readSheet(_ classId: ClassId, choices: Choices) async throws -> Sheet { try await ask("readSheet", classId, choices) }
  public func sizesOf(_ measured: Measured) async throws -> Sizes { try await ask("sizesOf", measured) }
  public func stepped(_ view: View, at: Place?, key: String, hasShift: Bool, rows: Double, columns: Double) async throws -> Stepped { try await ask("stepped", view, at, key, hasShift, rows, columns) }
  public func titleAt(_ x: Double, up: Double, columns: Double) async throws -> Double? { try await ask("titleAt", x, up, columns) }
}
