import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private struct Typing: CustomStringConvertible, Sendable {
  let detail: Door.StudentDetail
  /// Milliseconds between one key and the next.
  let wait: Int
  var description: String { "\(detail.rawValue), \(wait) ms" }

  static let all = [Door.StudentDetail.lastName, .number].flatMap { detail in
    [0, 15, 60].map { Typing(detail: detail, wait: $0) }
  }
}

/// The class list in Class Settings, typed down and up by the keyboard (docs/plans/class-settings-parity.md D4). It draws
/// only the students near the window.
@MainActor @Suite(.inTime)
struct ClassListKeysTests {
  private enum Way: CaseIterable {
    case `return`, up, down
    var key: String { [.return: "\r", .up: "\u{F700}"][self] ?? "\u{F701}" }
    var code: UInt16 { [.return: 36, .up: 126][self] ?? 125 }
  }

  @Test(
    "What is typed down a whole class and back up goes to the student whose box it was typed for", arguments: Typing.all
  )
  private func eachStudentGetsTheirOwn(_ one: Typing) async throws {
    let desk = try await PageInWindow.demoDesk(try OneMac())
    let id = try #require(desk.classId)
    // Half of the class is below the window.
    let page = PageInWindow(desk, at: .classSettings(id, tab: "students"), size: NSSize(width: 1440, height: 600))
    defer { page.close() }
    func rows() async throws -> [Door.StudentRow] {
      try await desk.door.rules.readStudentTab(id, order: .lastName, all: [], shown: [], find: "").rows
    }
    let students = try await rows()
    try #require(students.count > 25)
    let head = one.detail == .number ? "Student number" : "Last name"
    let window = page.spoken.window
    try await TypingTurn.take(window)
    func press(_ key: String, _ code: UInt16 = 0) async throws {
      try page.spoken.key(key, code)
      if one.wait > 0 { try await Task.sleep(for: .milliseconds(one.wait)) }
    }
    var had = students.map { $0.saved(one.detail) ?? "" }
    for (pass, way) in Way.allCases.enumerated() {
      let order = way == .up ? Array(students.indices.reversed()) : Array(students.indices)
      let given = students.indices.map { words(100 * (pass + 1) + $0, one.detail) }
      let start = try #require(try await rows().first { $0.id == students[order[0]].id })
      var box: NSTextField?
      try await until {
        box = page.field("\(head), \(start.fullName)")
        return box != nil
      }
      window.makeFirstResponder(nil)
      window.makeFirstResponder(box)
      for at in order {
        for letter in given[at] { try await press(String(letter)) }
        // The last is saved by Return.
        if at == order.last { try await press("\r", 36) } else { try await press(way.key, way.code) }
      }
      let got = try await saved(given, one.wait) {
        let now = try await rows()
        return students.map { row in now.first { $0.id == row.id }?.saved(one.detail) ?? "" }
      }
      // With no wait, faster than anyone types, what is typed may be dropped. None may go to another student.
      for at in students.indices where got[at] != given[at] && (one.wait > 0 || got[at] != had[at]) {
        let whose = given.firstIndex(of: got[at]).map { "what was typed for \(students[$0].fullName)" }
        Issue.record("\(way): \(students[at].fullName) has \(whose ?? "'\(got[at])'"), not '\(given[at])'")
      }
      try #require(one.wait == 0 || got == given)
      had = got
      // The last Return sent it down again. Only a click would stop it, so it arrives before the test puts it elsewhere.
      if way == .up, let next = try await rows().first(where: { $0.id == students[1].id }) {
        try await until { page.isIn("\(head), \(next.fullName)") }
        try await Task.sleep(for: .milliseconds(200))
      }
    }
  }

  /// What is saved: once it is all `due`, or with no wait between keys, once it changes no more.
  private func saved(_ due: [String], _ wait: Int, _ read: () async throws -> [String]) async throws -> [String] {
    var (got, before) = ([String](), [String]())
    if wait > 0 {
      try await until(tries: 150) {
        got = try await read()
        return got == due
      }
      return got
    }
    repeat {
      before = got
      try await Task.sleep(for: .seconds(2))
      got = try await read()
    } while got != before
    return got
  }

  /// A number of three figures, or as many letters.
  private func words(_ number: Int, _ detail: Door.StudentDetail) -> String {
    let letters = Array("abcdefghij")
    return detail == .number ? "\(number)" : String("\(number)".compactMap(\.wholeNumberValue).map { letters[$0] })
  }
}
