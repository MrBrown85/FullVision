import AppKit
import Foundation
import SwiftUI
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.BulletinsLabels

/// Bulletins on the Mac, to read (docs/plans/observations-bulletins-parity.md). One at a time: the app hidden in one test
/// is hidden for all of them.
@MainActor @Suite(.serialized)
struct BulletinsTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  @Test func thePageSaysWhatTheRulesGive() async throws {
    let page = try await PageInWindow.demo(mac, at: .page(.bulletins))
    defer { page.close() }
    try await page.shows("Lab safety form")
    let says = try await page.bulletinsRules()
    #expect(says.feed.sections.first?.isPinned == true && says.feed.sections.flatMap(\.cards).count == 3)
    for section in says.feed.sections {
      #expect(page.spoken.words.contains(section.name))
      for card in section.cards {
        let (bulletin, seen) = (card.bulletin, try #require(card.bulletin.seen))
        #expect(page.has("\(card.label), \(card.time)") && page.has(bulletin.words))
        let read = seen.notSeen.isEmpty ? seen.words : "\(seen.words) · \(seen.notSeen)"
        #expect(page.spoken.words.contains(read) && page.has(bulletin.reactions))
        if let link = bulletin.link { #expect(page.has(link.name) && page.has(link.site)) }
        for file in card.files { #expect(page.has("\(file.name) \(file.pages)")) }
      }
    }
    #expect(page.has(Labels.bulletins) && !page.has(Labels.pageOff))
    #expect(page.spoken.window.title == "FullVision — Bulletins")
  }

  /// What the page can't do yet opens today's FullVision, at this class and this bulletin.
  @Test func leadsToTodaysPage() async throws {
    let page = try await PageInWindow.demo(mac, at: .page(.bulletins))
    defer { page.close() }
    try await page.shows("Lab safety form")
    let first = try #require(try await page.bulletinsRules().feed.sections.first?.cards.first).bulletin
    let work = try #require(first.work)
    let presses = [
      Labels.write: "/bulletins?course=sci8&write=1", Labels.viewAsStudent: "/bulletins?course=sci8",
      Labels.change: "/bulletins?course=sci8&seen=\(first.id.rawValue)",
      work.title: "/assignments?course=sci8&open=\(work.id.rawValue)",
    ]
    for (name, address) in presses {
      try page.spoken.press(name)
      #expect(page.opened.last == "https://fullvision.ca" + address)
    }
  }

  /// Through the rules, and as they write it: one they don't give is no link.
  @Test func aLinkOpensAsTheRulesGiveIt() async throws {
    mac.bulletins([
      ["body": "One", "link_url": "https://www.example.com/a?b=1&c=2#d", "link_title": "Good Link"],
      ["body": "Two", "link_url": "ftp://example.com/a", "link_title": "Other Kind"],
    ])
    let page = PageInWindow(try await mac.signedIn(), at: .page(.bulletins))
    defer { page.close() }
    try await page.shows("Good Link")
    let link = try #require(
      try await page.bulletinsRules().feed.sections.flatMap(\.cards).compactMap(\.bulletin.link).first)
    try page.spoken.press("\(link.name), \(link.site), \(Labels.linkAsks)")
    #expect(page.opened == [link.href] && link.href == "https://www.example.com/a?b=1&c=2#d")
    #expect(page.has("Two") && !page.has("Other Kind"))
  }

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

  @Test func saysTheStudentPageIsOff() async throws {
    mac.bulletins([], isPageOn: false)
    let page = PageInWindow(try await mac.signedIn(), at: .page(.bulletins))
    defer { page.close() }
    try await page.shows(Labels.pageOff)
    let empty = try #require(try await page.bulletinsRules().feed.empty)
    #expect(page.has(empty.title))
    #expect(page.spoken.canPress(Labels.viewAsStudent) && page.spoken.canPress(Labels.write))
    try page.spoken.press(Labels.classSettings)
    let course = try #require(page.desk.classId).rawValue
    #expect(page.opened == ["https://fullvision.ca/dashboard?course=\(course)&manage=student-page"])
  }

  /// With none posted the link is there, and it goes with the class's own switch, not with what the server said of the page.
  @Test func viewAsStudentFollowsTheClassesOwnSwitch() async throws {
    mac.bulletins([])
    let page = PageInWindow(try await mac.signedIn(), at: .page(.bulletins))
    defer { page.close() }
    try await until { try await page.bulletinsRules().state == .here }
    let empty = try #require(try await page.bulletinsRules().feed.empty)
    try await page.shows(empty.title)
    #expect(page.spoken.canPress(Labels.viewAsStudent) && !page.has(Labels.pageOff))
    let course = try #require(page.desk.classId).rawValue
    _ = try await page.desk.door.engine.call("setStudentPageSwitch('\(course)', false)")
    try await until { !page.has(Labels.viewAsStudent) }
  }

  /// Not one word of there being none until they have been read, and a way to try again when they weren't.
  @Test func loadingAndFailedNeverSayThereAreNone() async throws {
    mac.server.refuse("list_bulletins", 500, #"{"message":"Failed to fetch"}"#)
    mac.server.hold("list_bulletins")
    let page = PageInWindow(try await mac.signedIn(), at: .page(.bulletins))
    defer { page.close() }
    try await page.shows(Labels.write)
    #expect(try await page.bulletinsRules().state == .coming)
    #expect(!page.has(Shared.tryAgain) && page.spoken.canPress(Labels.viewAsStudent))
    mac.server.letGo("list_bulletins")
    try await page.shows(Shared.tryAgain)
    #expect(page.spoken.canPress(Labels.viewAsStudent))
    let empty = try #require(try await page.bulletinsRules().feed.empty)
    #expect(page.has(empty.title))
    mac.bulletins([["body": "Here now"]])
    mac.server.allow("list_bulletins")
    try page.spoken.press(Shared.tryAgain)
    try await page.shows("Here now")
    #expect(!page.has(Shared.tryAgain))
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

  /// The page rules broken, as by a fault in them: the page says so, and goes on being kept fresh underneath.
  @Test func aReadThatThrowsSaysSoAndIsStillFollowed() async throws {
    mac.bulletins([["body": "First"]])
    let desk = try await mac.signedIn()
    let turns = try await HeldTurns(desk)
    let engine = desk.door.engine
    _ = try await engine.call(
      """
      (globalThis.__rules = FullVisionRules,
        globalThis.FullVisionRules = { ...__rules, readBulletinsPage() { throw new Error('broken'); } })
      """)
    let page = PageInWindow(desk, at: .page(.bulletins))
    defer { page.close() }
    try await page.shows(Shared.classFailed)
    try await until { try await turns.count() == 1 }
    _ = try await engine.call("globalThis.FullVisionRules = __rules")
    try page.spoken.press(Shared.tryAgain)
    try await page.shows("First")
    #expect(!page.has(Shared.classFailed))
    #expect(try await turns.count() == 1)
  }

  /// Asked for once as it opens and once each 15 seconds, and no more once the page has gone.
  @Test func followsWhileItIsOpen() async throws {
    mac.bulletins([["body": "First"]])
    let desk = try await mac.signedIn()
    let turns = try await HeldTurns(desk)
    let page = PageInWindow(desk, at: .page(.bulletins))
    defer { page.close() }
    try await page.shows("First")
    #expect(mac.server.count("list_bulletins") == 1)
    #expect(try await turns.count() == 1)
    mac.bulletins([["body": "Second"]])
    try await turns.pass()
    try await page.shows("Second")
    #expect(mac.server.count("list_bulletins") == 2 && !page.has("First"))
    desk.place = .page(.dashboard)
    try await until { try await turns.count() == 0 }
    // Back again: one of it, not two.
    desk.place = .page(.bulletins)
    try await until { try await turns.count() == 1 }
    try await until { mac.server.count("list_bulletins") == 3 }
  }

  enum Away: CaseIterable { case locked, minimised, closed, hidden }

  /// Goes away, or comes back. macOS's own news of the window and the app: a test's window is on no screen to minimise.
  private func go(_ away: Away, _ isAway: Bool, _ page: PageInWindow) async throws {
    let center = NotificationCenter.default
    switch away {
    case .locked:
      _ = try await page.desk.door.engine.call("setPageLock('checking', \(isAway))")
      try await until { page.desk.isLocked == isAway }
    case .minimised:
      let name = isAway ? NSWindow.didMiniaturizeNotification : NSWindow.didDeminiaturizeNotification
      center.post(name: name, object: page.spoken.window)
    case .closed:
      let name = isAway ? NSWindow.willCloseNotification : NSWindow.didBecomeKeyNotification
      center.post(name: name, object: page.spoken.window)
    case .hidden:
      center.post(name: isAway ? NSApplication.didHideNotification : NSApplication.didUnhideNotification, object: NSApp)
    }
  }

  /// Nothing is asked while no one can see it or use it, and once when they can.
  @Test(arguments: Away.allCases) func asksNothingWhileAway(_ away: Away) async throws {
    mac.bulletins([["body": "First"]])
    let desk = try await mac.signedIn()
    let turns = try await HeldTurns(desk)
    let page = PageInWindow(desk, at: .page(.bulletins))
    defer { page.close() }
    try await page.shows("First")
    try await until { try await turns.count() == 1 }
    try await go(away, true, page)
    try await until { try await turns.count() == 0 }
    try await turns.pass()
    let asked = mac.server.count("list_bulletins")
    try await go(away, false, page)
    try await until { try await turns.count() == 1 }
    try await until { mac.server.count("list_bulletins") == asked + 1 }
    try await Task.sleep(for: .milliseconds(300))
    #expect(mac.server.count("list_bulletins") == asked + 1)
  }
}
