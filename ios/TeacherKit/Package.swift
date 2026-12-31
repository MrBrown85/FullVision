// swift-tools-version:6.0
// What runs the web's data layer and grade math in the teacher's iPhone app. It builds for macOS too, for its tests.
import PackageDescription

let package = Package(
  name: "TeacherKit",
  platforms: [.iOS("26.0"), .macOS("26.0")],
  products: [
    .library(name: "TeacherKit", targets: ["TeacherKit"]),
    // Crash and error reports, scrubbed: the one Sentry is in.
    .library(name: "TeacherReports", targets: ["TeacherReports"]),
    // For tests alone: the server they talk to.
    .library(name: "TeacherKitTesting", targets: ["TeacherKitTesting"]),
  ],
  dependencies: [
    .package(path: "../FullVisionKit"),
    .package(url: "https://github.com/getsentry/sentry-cocoa", exact: "9.37.1"),
  ],
  targets: [
    .target(name: "TeacherKit", dependencies: [.product(name: "FullVisionKeychain", package: "FullVisionKit")]),
    .target(name: "TeacherReports", dependencies: [.product(name: "Sentry", package: "sentry-cocoa")]),
    .testTarget(name: "TeacherReportsTests", dependencies: ["TeacherReports", "TeacherKitTesting"]),
    .target(name: "TeacherKitTesting", dependencies: ["TeacherKit"], path: "Tests/TeacherKitTesting"),
    .testTarget(
      name: "TeacherKitTests",
      dependencies: [
        "TeacherKit", "TeacherKitTesting", .product(name: "FullVisionKeychain", package: "FullVisionKit"),
      ]),
  ]
)
