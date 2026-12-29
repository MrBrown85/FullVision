import Foundation
import SQLite3
import TeacherKitTesting
import Testing

@testable import TeacherKit

/// A damaged store with work waiting in it, on a disk with too little room for the new one. The work is in the one or
/// the other, whatever the room.
@Suite(.inTime, .serialized)
struct DamagedStoreTests {
  /// A disk of its own, in memory, gone with the test.
  private final class Disk {
    let place: URL
    private let device: String

    init() throws {
      place = try Scratch.made()
      let blocks = 16 * 2048
      device = try Self.run("hdiutil", "attach", "-nomount", "ram://\(blocks)").trimmingCharacters(
        in: .whitespacesAndNewlines)
      _ = try Self.run("newfs_hfs", device)
      try FileManager.default.createDirectory(at: place, withIntermediateDirectories: true)
      _ = try Self.run("mount", "-t", "hfs", "-o", "nobrowse", device, place.path)
    }

    deinit {
      _ = try? Self.run("umount", "-f", place.path)
      _ = try? Self.run("hdiutil", "detach", device)
    }

    private static func run(_ words: String...) throws -> String {
      let (process, pipe) = (Process(), Pipe())
      process.executableURL = URL(filePath: "/usr/bin/env")
      process.arguments = words
      process.environment = ["PATH": "/usr/bin:/bin:/usr/sbin:/sbin"]
      process.standardOutput = pipe
      try process.run()
      let said = pipe.fileHandleForReading.readDataToEndOfFile()
      process.waitUntilExit()
      try #require(process.terminationStatus == 0, "\(words)")
      return String(bytes: said, encoding: .utf8) ?? ""
    }

    private var filler: URL { place.appending(path: "filler") }

    func fill(leaving kilobytes: Int) throws {
      try Data().write(to: filler)
      let file = try FileHandle(forWritingTo: filler)
      var piece = 1 << 20
      while piece >= 4096 {
        do { try file.write(contentsOf: Data(count: piece)) } catch { piece /= 2 }
      }
      let size = try file.seekToEnd()
      try file.truncate(atOffset: size - UInt64(min(Int(size), kilobytes * 1024)))
      try file.close()
    }

    /// The room comes back a moment after the file goes.
    func makeRoom() throws {
      try FileManager.default.removeItem(at: filler)
      for _ in 0..<200 {
        let facts = try FileManager.default.attributesOfFileSystem(forPath: place.path)
        if (facts[.systemFreeSize] as? Int ?? 0) > 4 << 20 { return }
        Thread.sleep(forTimeInterval: 0.05)
      }
      Issue.record("The disk is still full")
    }
  }

  private let photo = Data(repeating: 7, count: 100_000)

  /// Work that waits, then settings that fill the file, and damage among those.
  private func damagedStore(_ url: URL) throws {
    var store = Store(url: url, locksWithScreen: false)
    #expect(
      store?.write(rows: #"[{"space":"waiting","key":"a","value":"4"},{"space":"waiting","key":"b","value":"3"}]"#)
        == "")
    let name = try #require(store?.put(photo, type: "image/jpeg"))
    #expect(store?.keep(#"[{"meta":{"id":"p"},"photo":"\#(name)"}]"#) == "")
    #expect(store?.keep(copy: "report", "pages") == true)
    for index in 0..<200 { store?.set("key\(index)", String(repeating: "x", count: 2000)) }
    store = nil  // closing it puts everything in the one file
    let file = try FileHandle(forWritingTo: url)
    let size = try file.seekToEnd()
    try file.seek(toOffset: size * 3 / 4 / 4096 * 4096)
    try file.write(contentsOf: Data(repeating: 255, count: 4096 * 4))
    try file.close()
  }

  private func expectWork(_ store: Store, _ after: Comment) {
    #expect(store.rows(in: "waiting") == #"[["a",4],["b",3]]"#, after)
    #expect(store.get("key0") != nil, after)
    #expect(store.waiting() == #"[{"id":"p"}]"#, after)
    let files =
      store.files(of: "p").flatMap { try? JSONSerialization.jsonObject(with: Data($0.utf8)) } as? [String: Any]
    let name = (files?["photo"] as? [String: Any])?["file"] as? String
    #expect(name.flatMap(store.file)?.data == photo, after)
    #expect(store.copy("report") == "pages", after)
  }

  @Test(arguments: [0, 64, 200, 400, 800, 1600])
  func nothingIsLostHoweverFullTheDisk(_ room: Int) throws {
    let disk = try Disk()
    defer { withExtendedLifetime(disk) {} }
    let url = disk.place.appending(path: "Teacher/store.sqlite")
    try damagedStore(url)
    try disk.fill(leaving: room)
    for _ in 0..<2 {
      if let store = Store(url: url, locksWithScreen: false) { expectWork(store, "with \(room) KB") }
    }
    try disk.makeRoom()
    expectWork(try #require(Store(url: url, locksWithScreen: false)), "with room again")
    // The new one is whole, and keeps.
    try #require(Store(url: url, locksWithScreen: false)).set("mark", "4")
    let again = try #require(Store(url: url, locksWithScreen: false))
    #expect(again.get("mark") == "4")
    expectWork(again, "opened again")
  }

  /// The app was stopped with the new store written and not yet in the damaged one's place.
  @Test func aStoppedAppCarriesOnWithTheNewStore() throws {
    let url = try Scratch.made().appending(path: "store.sqlite")
    let mended = url.deletingLastPathComponent().appending(path: "mended.sqlite")
    #expect(
      Store(url: mended, locksWithScreen: false)?.write(rows: #"[{"space":"waiting","key":"a","value":"4"}]"#) == "")
    try Data(repeating: 65, count: 9000).write(to: url)
    let store = try #require(Store(url: url, locksWithScreen: false))
    #expect(store.rows(in: "waiting") == #"[["a",4]]"#)
    #expect(!FileManager.default.fileExists(atPath: mended.path))
  }
}
