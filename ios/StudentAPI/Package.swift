// swift-tools-version:6.0
// The contract (docs/api/student-app.json) as Swift types, made by Apple's generator at build time and never committed.
import PackageDescription

let package = Package(
  name: "StudentAPI",
  platforms: [.iOS("26.0"), .macOS(.v15)],
  products: [.library(name: "StudentAPI", targets: ["StudentAPI"])],
  dependencies: [
    .package(url: "https://github.com/apple/swift-openapi-generator", from: "1.7.0"),
    .package(url: "https://github.com/apple/swift-openapi-runtime", from: "1.8.0"),
  ],
  targets: [
    .target(
      name: "StudentAPI",
      dependencies: [.product(name: "OpenAPIRuntime", package: "swift-openapi-runtime")],
      plugins: [.plugin(name: "OpenAPIGenerator", package: "swift-openapi-generator")]
    )
  ]
)
