// swift-tools-version:6.0
// What the students' app and the teacher's app both use: the look, the Keychain and the document camera.
import PackageDescription

let package = Package(
  name: "FullVisionKit",
  platforms: [.iOS("26.0"), .macOS(.v15)],
  products: [
    .library(name: "FullVisionKit", targets: ["FullVisionKit"]),
    // Alone, for the Mac app: the rest draws with the iPhone's own parts.
    .library(name: "FullVisionKeychain", targets: ["FullVisionKeychain"]),
  ],
  targets: [
    .target(name: "FullVisionKit", dependencies: ["FullVisionKeychain"]),
    .target(name: "FullVisionKeychain"),
  ]
)
