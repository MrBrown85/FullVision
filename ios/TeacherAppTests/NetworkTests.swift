import Foundation
import Testing

@testable import TeacherApp
@testable import TeacherKit

/// A request from the data layer as the server gets it: the address, the query, the key and token, the body.
struct NetworkTests {
  @Test func rpcGoesWithTheKeyTokenAndBody() throws {
    let json = """
      {"method":"POST","path":"/rest/v1/rpc/upsert_tag_score","headers":{"x-fv-client":"c1"},"body":{"p_value":3}}
      """
    let request = try #require(Network.request(json, token: "t0ken"))
    #expect(request.url?.absoluteString == Server.url.absoluteString + "/rest/v1/rpc/upsert_tag_score")
    #expect(request.httpMethod == "POST")
    #expect(request.value(forHTTPHeaderField: "apikey") == Server.key)
    #expect(request.value(forHTTPHeaderField: "Authorization") == "Bearer t0ken")
    #expect(request.value(forHTTPHeaderField: "x-fv-client") == "c1")
    let body = try JSONSerialization.jsonObject(with: try #require(request.httpBody)) as? [String: Int]
    #expect(body == ["p_value": 3])
  }

  @Test func tableReadCarriesItsQuery() throws {
    let json = #"{"method":"GET","path":"/rest/v1/criterion_tag","query":[["criterion_id","in.(\"a\",\"b\")"]]}"#
    let request = try #require(Network.request(json, token: nil))
    let items = URLComponents(url: try #require(request.url), resolvingAgainstBaseURL: false)?.queryItems
    #expect(items?.first { $0.name == "criterion_id" }?.value == "in.(\"a\",\"b\")")
    #expect(request.value(forHTTPHeaderField: "Authorization") == "Bearer " + Server.key)
    #expect(request.httpBody == nil)
  }
}

/// Restore Account's day, as the web page writes it.
@MainActor
struct RestoreTests {
  @Test func deletionDayIsThirtyDaysOn() {
    #expect(Teacher.deletionDay("2026-12-01T10:00:00.123+00:00") == "December 31, 2026")
    #expect(Teacher.deletionDay("not a date") == "30 days from now")
  }
}
