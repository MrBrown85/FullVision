// swift-tools-version:6.0
// What runs the web's data layer and grade math in the teacher's apps: the iPhone's, and the Mac and iPad's.
import PackageDescription

let package = Package(
  name: "TeacherKit",
  platforms: [.iOS("26.0"), .macOS("26.0")],
  products: [
    .library(name: "TeacherKit", targets: ["TeacherKit"]),
    // For tests alone: the server they talk to.
    .library(name: "TeacherKitTesting", targets: ["TeacherKitTesting"]),
  ],
  dependencies: [.package(path: "../FullVisionKit")],
  targets: [
    .target(name: "TeacherKit", dependencies: [.product(name: "FullVisionKeychain", package: "FullVisionKit")]),
    .target(name: "TeacherKitTesting", dependencies: ["TeacherKit"], path: "Tests/TeacherKitTesting"),
    .testTarget(name: "TeacherKitTests", dependencies: ["TeacherKit", "TeacherKitTesting"]),
  ]
)
