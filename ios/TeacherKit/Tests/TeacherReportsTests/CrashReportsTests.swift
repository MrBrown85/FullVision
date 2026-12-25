import Sentry
import TeacherKitTesting
import Testing

@testable import TeacherReports

/// What leaves with a report, beyond its words (ScrubTests): tests/sentry-scrub.test.js's breadcrumbs and events.
@Suite(.inTime)
struct CrashReportsTests {
  static let student = "https://fullvision.ca/student?id=3f2b8c1a-9d4e-4f6a-8b7c-1e2d3f4a5b6c#notes"

  @Test func anEmptyAddressAndADebugBuildStartNothing() {
    CrashReports.start(dsn: "", environment: "test", debug: false)
    CrashReports.start(dsn: "https://key@example.invalid/1", environment: "test", debug: true)
    #expect(!SentrySDK.isEnabled)
  }

  @Test func aConsoleBreadcrumbIsDropped() {
    let crumb = Breadcrumb(level: .warning, category: "console")
    crumb.message = "Maya Okafor"
    #expect(CrashReports.scrub(crumb) == nil)
  }

  @Test func aRequestKeepsItsMethodAddressAndStatus() throws {
    let crumb = Breadcrumb(level: .info, category: "http")
    crumb.data = ["method": "POST", "status_code": 400, "url": Self.student, "http.query": "name=Maya"]
    let data = try #require(CrashReports.scrub(crumb)?.data)
    #expect(data.keys.sorted() == ["method", "status_code", "url"])
    #expect(data["url"] as? String == "https://fullvision.ca/student")
  }

  @Test func anEventKeepsItsErrorAndStackAndNothingPersonal() throws {
    let event = Event(level: .error)
    event.user = User(userId: "1234567")
    event.extra = ["name": "Maya Okafor"]
    event.tags = ["course": "Science 8"]
    event.context = ["os": ["name": "macOS"], "state": ["comment": "struggled"]]
    let exception = Exception(value: "no student \"Maya Okafor\"", type: "NSRangeException")
    exception.mechanism = Mechanism(type: "nsexception")
    exception.mechanism?.desc = "Maya Okafor"
    let frame = Frame()
    frame.function = "draw"
    frame.package = "/Users/cbrown/Applications/FullVision.app"
    frame.vars = ["name": "Maya Okafor"]
    exception.stacktrace = SentryStacktrace(frames: [frame], registers: [:])
    event.exceptions = [exception]

    let out = try #require(CrashReports.scrub(event))
    #expect(out.user == nil && out.extra == nil && out.tags == nil)
    #expect(out.context?.keys.sorted() == ["os"])
    #expect(out.exceptions?.first?.type == "NSRangeException")
    #expect(out.exceptions?.first?.value == "no student \"[value]\"")
    #expect(out.exceptions?.first?.mechanism?.desc == nil)
    #expect(frame.function == "draw" && frame.vars == nil)
    #expect(frame.package == "/Users/[name]/Applications/FullVision.app")
  }
}
