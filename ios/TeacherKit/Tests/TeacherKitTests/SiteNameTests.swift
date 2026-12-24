import Foundation
import Testing

@testable import TeacherKit

/// The pack reads an address as a browser does (scripts/teacher-pack/window.mjs, URL), with Swift to write a site's name in
/// code. tests/teacher-pack.test.js has every other part of an address.
struct SiteNameTests {
  /// Each name, and what node 26 makes of it. '' is refused.
  private static let names = [
    ("école.example.com", "xn--cole-9oa.example.com"),
    ("ÉCOLE.example.com", "xn--cole-9oa.example.com"),
    ("e\u{301}cole.example.com", "xn--cole-9oa.example.com"),
    ("forêt-noël.example.com", "xn--fort-nol-m1ao.example.com"),
    ("garçon.example.com", "xn--garon-0ra.example.com"),
    ("straße.example.com", "xn--strae-oqa.example.com"),
    ("über.example.com", "xn--ber-goa.example.com"),
    ("señor.example.com", "xn--seor-hqa.example.com"),
    ("łódź.example.com", "xn--d-uga0v4h.example.com"),
    ("İstanbul.example.com", "xn--istanbul-o0e.example.com"),
    ("ılık.example.com", "xn--lk-gpab.example.com"),
    ("œuvre-æ.example.com", "xn--uvre--wra17e.example.com"),
    ("xʷməθkʷəy\u{313}əm.example.com", "xn--xwmkwym-hddcb95rpyc.example.com"),
    ("日本.example.com", "xn--wgv71a.example.com"),
    ("学校.中国", "xn--48s290a.xn--fiqs8s"),
    ("한국.example.com", "xn--3e0b707e.example.com"),
    ("школ\u{430}.рф", "xn--80atdl2c.xn--p1ai"),
    ("σχολείος.example.com", "xn--kxalrpdsb6a.example.com"),
    ("مدرسة.example.com", "xn--ogblgi1g.example.com"),
    ("בית.example.com", "xn--5dbq5c.example.com"),
    ("हिन्दी.example.com", "xn--j2bd4cyah0f.example.com"),
    ("ไทย.example.com", "xn--o3cw4h.example.com"),
    ("schoolшкол\u{430}.example.com", "xn--school-8nf3fj3a2i.example.com"),
    ("a\u{430}a.example.com", "xn--aa-7kc.example.com"),
    ("日本école.example.com", "xn--cole-9oa5226mo4b.example.com"),
    ("ａｂｃ.example.com", "abc.example.com"),
    ("example。com", "example.com"),
    ("é_x.example.com", "xn--_x-9ia.example.com"),
    ("☃.example.com", "xn--n3h.example.com"),
    ("😀.example.com", "xn--e28h.example.com"),
    ("a\u{AD}é.example.com", "xn--a-bga.example.com"),
    ("xn--cole-9oa.example.com", "xn--cole-9oa.example.com"),
    ("XN--COLE-9OA.example.com", "xn--cole-9oa.example.com"),
    ("xn--a.example.com", "xn--a.example.com"),
    ("xn--zzzzzz99999.example.com", "xn--zzzzzz99999.example.com"),
    ("xn--example-.com", "xn--example-.com"),
    ("é.xn--cole-9oa.example.com", "xn--9ca.xn--cole-9oa.example.com"),
    ("xn--cole-9oa.écoles.example.com", "xn--cole-9oa.xn--coles-9ra.example.com"),
    ("xn--é.example.com", ""),
    ("xn--cole-é.example.com", ""),
    ("a\u{200D}b.example.com", ""),
    ("é b.example.com", ""),
    ("é%.example.com", ""),
  ]

  /// A browser takes these, and here they are refused.
  private static let refused = [
    "é!.example.com", "²", "école..example.com", "é\(String(repeating: "a", count: 57)).example.com",
  ]

  @Test func aSitesNameIsReadAsABrowserReadsIt() async throws {
    let engine = try await Pack.open(Pack.freshStore(), host: nil).engine
    func read(_ name: String) async throws -> String? {
      let quoted = String(bytes: try JSONEncoder().encode("https://\(name)/a"), encoding: .utf8) ?? ""
      return try await engine.call("(() => { try { return new URL(\(quoted)).href } catch { return '' } })()")
    }
    for (name, coded) in Self.names {
      #expect(try await read(name) == (coded.isEmpty ? #""""# : #""https://\#(coded)/a""#), "\(name)")
    }
    for name in Self.refused { #expect(try await read(name) == #""""#, "\(name)") }
  }
}
