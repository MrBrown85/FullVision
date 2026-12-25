import AppKit
import Foundation
import SwiftUI
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Bulletins on the Mac, to read (docs/plans/observations-bulletins-parity.md).
@MainActor @Suite(.inTime)
struct BulletinsTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  /// The address as the rules give it, and what opens. The three marks in code are the only change ever made to it.
  @Test(arguments: [
    ("https://www.example.com/a/b-c_d?usp=sharing&x=1#top", "https://www.example.com/a/b-c_d?usp=sharing&x=1#top"),
    ("http://example.com:8080/%C3%A9", "http://example.com:8080/%C3%A9"),
    ("https://example.com/a?list[]=1|2", "https://example.com/a?list%5B%5D=1%7C2"),
    ("https://example.com/a|b[1]#c|d", "https://example.com/a%7Cb%5B1%5D#c%7Cd"),
    ("https://example.com/a?x=%7C|", "https://example.com/a?x=%7C%7C"),
    ("https://[example.com]/a", nil), ("https://example|.com/a", nil), ("https://example.org/a", nil),
    ("https://name@example.com/a", nil), ("https://name:word@example.com/a", nil),
    ("https://example.com/a b", nil), ("https://example.com/a?b={c}^d", nil), ("https://example.com/100%", nil),
    ("ftp://example.com/a", nil), ("file:///a", nil), ("https://example.com", nil), ("", nil),
  ])
  func onlyTheRulesOwnAddressOpens(_ address: String, _ opens: String?) {
    let link = Door.BulletinLink(href: address, site: "example.com", name: "A")
    #expect(link.opens?.absoluteString == opens)
  }

  @Test func anotherClassShowsNothingOfTheLast() async throws {
    let page = try await PageInWindow.demo(mac, at: .page(.bulletins))
    defer { page.close() }
    try await page.shows("Lab safety form")
    _ = try await page.desk.door.engine.call(
      """
      (saveCourses({ ...COURSES, sci8b: { ...COURSES.sci8, id: 'sci8b', name: 'Block B' } }),
        saveStudents('sci8b', getStudents('sci8')))
      """)
    await page.desk.openClass(Door.ClassId(rawValue: "sci8b"))
    #expect(page.desk.classId?.rawValue == "sci8b")
    try await until { try await page.bulletinsRules().state == .here }
    let none = try #require(try await page.bulletinsRules().feed.empty)
    try await page.shows(none.title)
    #expect(!page.has("Lab safety form"))
  }
}
