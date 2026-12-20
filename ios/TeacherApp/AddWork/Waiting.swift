import Foundation

/// The Add Work sheet as scripts/teacher-pack/add-work.mjs gives it: what waits for each student, and the scan being
/// split. Every word and count in it is the data layer's.
struct Waiting: Decodable, Sendable {
  /// Counts up with each answer, so an older one that arrives late is known.
  let no: Int
  let title: String
  let rows: [Row]
  /// Students who would be added now, and "Add Work for 3 Students".
  let ready: Int, label: String
  /// Pieces on students' rows.
  let waiting: Int
  /// Students with nothing in and nothing waiting.
  let notIn: Int
  let said: String
  /// After Add Work: "Added Work for 2 Students", "1 set to Handed in on paper", "3 pieces left on the scan.", and who
  /// is still not in.
  let done: Bool
  let doneTitle: String, paperLine: String, leftLine: String
  let still: [Person]
  /// What leaving lets go: "3 pieces are waiting."
  let waits: String
  /// The students added, in the order their pieces came off the scan.
  let scanOrder: [String]
  let scan: Scan?

  struct Person: Decodable, Identifiable, Sendable { let id: String, name: String }

  struct Row: Decodable, Identifiable, Sendable {
    let id: String, name: String, first: String
    /// 'none', 'work' or 'paper': what is in already, and in words.
    let had: String, already: String
    let conflict: Conflict?
    let pieces: [Piece]
    /// 'add', 'replace' and 'skip', when pages wait for a student with work in.
    let choices: [String]
    let choice: String?
    let onPaper: Bool
    let note: String
  }

  /// Pages waiting on a student's row.
  struct Piece: Decodable, Identifiable, Sendable {
    let id: String, what: String, key: String
  }

  /// Work already in: "Cece already sent 2 photos", when, and what Replace Them would delete.
  struct Conflict: Decodable, Sendable {
    let line: String, when: String
    let onPaper: Bool
    let pages: Int
    let warning: String
  }

  struct Student: Decodable, Identifiable, Equatable, Sendable { let id: String, name: String }

  struct Scan: Decodable, Sendable {
    let per: Int, most: Int
    let leaveOut: Bool
    let blanks: String
    let byList: Bool
    let listRefusal: String, line: String, stickers: String
    let named: Int, unnamed: Int, twice: Int
    let check: String
    let canCheck: Bool
    let pieces: [Cut]
    /// Every page, when all are left out as blank.
    let loose: [Tile]
  }

  /// One piece of the scan: the pages from one cut to the next, and whose they are.
  struct Cut: Decodable, Identifiable, Sendable {
    let at: Int, first: Int
    let key: String, range: String
    let sid: String, name: String
    /// The name read on its first page, offered only.
    let offered: Student?
    /// Whether that page has been read for a name.
    let read: Bool
    let twice: Bool
    let note: String
    let bySticker: Bool, useSticker: Bool
    let pages: [Tile]
    let size: Int
    let fewer: Bool, more: Bool
    var id: Int { first }
  }

  struct Tile: Decodable, Identifiable, Sendable {
    let no: Int, key: String
    let blank: Bool, out: Bool
    var id: Int { no }
  }

  /// A student who fits the letters typed; `on`: the piece they are named on already.
  struct Fit: Decodable, Identifiable, Sendable { let id: String, name: String, on: String }
}
