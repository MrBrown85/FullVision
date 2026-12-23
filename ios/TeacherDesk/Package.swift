// swift-tools-version:6.0
// The teacher's large screens, on the Mac and the iPad
// (docs/decisions/2026-12-20-one-teacher-app-iphone-ipad-mac.md).
import PackageDescription

let package = Package(
  name: "TeacherDesk",
  platforms: [.iOS("26.0"), .macOS("26.0")],
  products: [.library(name: "TeacherDesk", targets: ["TeacherDesk"])],
  dependencies: [.package(path: "../TeacherKit")],
  targets: [
    .target(
      name: "TeacherDesk", dependencies: ["TeacherKit", .product(name: "TeacherReports", package: "TeacherKit")]),
    .testTarget(
      name: "TeacherDeskTests",
      dependencies: ["TeacherDesk", .product(name: "TeacherKitTesting", package: "TeacherKit")]),
  ]
)
