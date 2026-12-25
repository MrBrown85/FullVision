import SwiftUI
import TeacherKit
import UniformTypeIdentifiers

/// What is dragged over Add Work: files and folders from the Mac, or a file already on the page. A file of the page's own has
/// a type of its own, so a file from the Finder is never taken for it, nor the other way.
struct WorkDrop: DropDelegate {
  static let own = UTType(importedAs: "ca.fullvision.placed-work")
  static let types: [UTType] = [.fileURL, own]
  /// What Choose Files… offers.
  static let chosen: [UTType] = [.image, .pdf]

  /// Nil for the page itself.
  let row: Rules.WorkRow?
  let model: AddWorkModel

  /// Holds a file of the page's. `from` is nil for one that waits.
  @MainActor static func hold(_ fileId: String, from: Door.StudentId?, in model: AddWorkModel) -> NSItemProvider {
    model.heldFile = fileId
    return marked(own)
  }

  static func marked(_ type: UTType) -> NSItemProvider {
    let item = NSItemProvider()
    item.registerDataRepresentation(for: type, visibility: .ownProcess) { done in
      done(Data(), nil)
      return nil
    }
    return item
  }

  private func isOwn(_ info: DropInfo) -> Bool { info.hasItemsConforming(to: [Self.own]) }

  func validateDrop(info: DropInfo) -> Bool {
    guard !model.isRunning, model.shown?.scan == nil else { return false }
    return isOwn(info) ? row != nil && model.heldFile != nil : info.hasItemsConforming(to: [.fileURL])
  }

  func dropEntered(info: DropInfo) { hold(info) }

  func dropUpdated(info: DropInfo) -> DropProposal? {
    guard validateDrop(info: info), !(isOwn(info) && isThere) else { return DropProposal(operation: .cancel) }
    hold(info)
    return DropProposal(operation: isOwn(info) ? .move : .copy)
  }

  func dropExited(info: DropInfo) { model.letGo() }

  func performDrop(info: DropInfo) -> Bool {
    model.letGo()
    if isOwn(info) {
      guard let row, let file = model.heldFile, !isThere else { return false }
      model.heldFile = nil
      model.act { try await $0.fileDid(.move, fileId: file, to: row.studentId.rawValue) }
      return true
    }
    let items = info.itemProviders(for: [.fileURL])
    let student = row?.studentId
    Task {
      var files: [URL] = []
      for item in items { if let url = await Self.file(item) { files.append(url) } }
      model.give(files, to: student)
    }
    return !items.isEmpty
  }

  /// The file is on this student already.
  private var isThere: Bool {
    guard let row, let held = model.heldFile else { return false }
    return ([row.own] + row.late).contains { $0.files.contains { $0.id == held } }
  }

  private func hold(_ info: DropInfo) {
    let isPlaced = model.page?.waiting.contains { $0.id == model.heldFile } == false
    model.hold(over: row?.studentId, isMove: isOwn(info) && isPlaced)
  }

  static func file(_ item: NSItemProvider) async -> URL? {
    await withCheckedContinuation { done in
      _ = item.loadObject(ofClass: URL.self) { url, _ in done.resume(returning: url) }
    }
  }
}
