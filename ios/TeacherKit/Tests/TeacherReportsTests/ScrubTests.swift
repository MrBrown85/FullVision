import Testing

@testable import TeacherReports

/// A crash report's words carry nothing personal: the cases tests/sentry-scrub.test.js gives the web page's scrubbing.
struct ScrubTests {
  static let sid = "3f2b8c1a-9d4e-4f6a-8b7c-1e2d3f4a5b6c"
  static let jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.c2lnbmF0dXJl"
  static let personal = [
    "Maya", "Okafor", "2012-04-17", sid, "1234567", "K7P-3QX", "K7M4-QX2P", "eyJ", "Science 8", "struggled",
    "surreyschools",
  ]

  @Test(arguments: [
    "invalid input syntax for type date: \"2012-04-17\"",
    "invalid input syntax for type uuid: \"Maya Okafor\"",
    "enrollment \(sid) not found",
    "Key (email)=(maya.okafor@student.surreyschools.ca) already exists.",
    "Key (student_number)=(1234567) already exists.",
    "Unexpected token 'M', \"Maya Okafor\" is not valid JSON",
    "Failed to execute 'querySelector' on 'Document': '#Mo Okafor (she/her)' is not a valid selector.",
    "Non-Error promise rejection captured with value: Maya struggled with fractions",
    "Object captured as promise rejection with keys: Science 8 Block B, code",
    "slip K7P-3QX was already used",
    "card K7M4-QX2P failed to print",
    "JWT expired: \(jwt)",
    "Failed to fetch https://x.supabase.co/rest/v1/student?id=eq.\(sid)",
    "Outbox dropped save_observation: value too long for \"Maya struggled with fractions\"",
  ])
  func masksPersonalWords(_ words: String) {
    let out = Scrub.text(words)
    for word in Self.personal { #expect(!out.contains(word), "\(out)") }
  }

  @Test func keepsWhatReadsLikeCode() {
    let out = Scrub.text("duplicate key value violates unique constraint \"enrollment_student_id_course_id_key\"")
    #expect(out.contains("\"enrollment_student_id_course_id_key\""))
    #expect(Scrub.text("Missing RPC: upsert_term_rating") == "Missing RPC: upsert_term_rating")
    #expect(
      Scrub.url("https://x.supabase.co/rest/v1/rpc/get_class_bundle?x=1")
        == "https://x.supabase.co/rest/v1/rpc/get_class_bundle")
  }
}
