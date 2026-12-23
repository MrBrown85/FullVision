import FullVisionKit
import Testing

/// A bulletin opens only web addresses: anything else in one has no card to press.
struct BulletinLinkTests {
  @Test(arguments: [
    "https://www.example.ca/trip?day=2#map", "http://example.ca/", "HTTPS://Example.ca/Trip",
  ])
  func aWebAddressIsALinkAsItWasWritten(_ address: String) {
    let link = BulletinLink(title: "Field Trip", address: address)
    #expect(link?.url.absoluteString == address)
    #expect(link?.title == "Field Trip")
  }

  @Test(arguments: [
    nil, "", "see the board", "example.ca/trip", "https://", "https:///trip", "mailto:office@example.ca",
    "tel:6045550100", "javascript:alert(1)", "file:///etc/hosts", "file://example.ca/trip", "ftp://example.ca/trip",
  ])
  func anythingElseIsNone(_ address: String?) {
    #expect(BulletinLink(title: "Field Trip", address: address) == nil)
  }
}
