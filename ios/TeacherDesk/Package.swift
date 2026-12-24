// swift-tools-version:6.0
// The teacher's large screens, on the Mac now and the iPad later
// (docs/decisions/2026-12-20-one-teacher-app-iphone-ipad-mac.md).
import PackageDescription

let package = Package(
  name: "TeacherDesk",
  platforms: [.macOS("26.0")],
  products: [.library(name: "TeacherDesk", targets: ["TeacherDesk"])],
  dependencies: [.package(path: "../TeacherKit")],
  targets: [
    .target(
      name: "TeacherDesk", dependencies: ["TeacherKit", .product(name: "TeacherReports", package: "TeacherKit")]),
    .testTarget(
      name: "TeacherDeskTests",
      // TeacherKit by name too: the tests read its types, and without it a build kept from another branch ran them
      // against the old layout (GradebookMarksTests, Dec 24 2026).
      dependencies: ["TeacherDesk", "TeacherKit", .product(name: "TeacherKitTesting", package: "TeacherKit")]),
  ]
)
