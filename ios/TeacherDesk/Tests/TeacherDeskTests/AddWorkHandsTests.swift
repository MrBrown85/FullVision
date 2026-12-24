import AppKit
import SwiftUI
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Whose work a page becomes when a hand puts it there on the Mac: a drag, a menu, and a name typed with the keyboard
/// (docs/plans/add-work-parity.md). Each works the page in a window as a teacher does.
@MainActor @Suite(.serialized)
struct AddWorkHandsTests {
  private let mac: OneMac
  private let folder = FileManager.default.temporaryDirectory.appending(path: "hands-\(UUID().uuidString)")
  init() throws {
    mac = try OneMac()
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
  }

  private struct Opened {
    let model: AddWorkModel
    let page: PageInWindow
    /// Two with nothing in.
    let one: Rules.WorkRow
    let two: Rules.WorkRow

    @MainActor func files(_ row: Rules.WorkRow) -> [String] {
      model.page?.rows.first { $0.studentId == row.studentId }?.own.files.map(\.name) ?? []
    }
    @MainActor var waiting: [Rules.WaitingFile] { model.page?.waiting ?? [] }
  }

  private func opened(_ names: [String]) async throws -> Opened {
    let (desk, model) = try await AddWorkTests.opened(mac)
    let rows = try #require(model.page?.rows.filter { $0.own.alreadyIn == "Nothing in" && $0.paper != nil })
    try #require(rows.count > 1)
    let page = PageInWindow(desk)
    model.give(try names.map(file), to: nil)
    try await until { model.page?.waiting.count == names.count }
    try await TypingTurn.take(page.spoken.window)
    return Opened(model: model, page: page, one: rows[0], two: rows[1])
  }

  private func file(_ name: String) throws -> URL {
    let pages = name.hasSuffix(".pdf") ? ["Ana", "Ben", "Cam"] : ["Lab"]
    return try AddWorkTests.file(name, pages, in: folder)
  }

  @Test("C8 F14: a file goes to the student it is dropped on, after what waits there, and to nobody dropped elsewhere")
  func aFileGoesToTheStudentItIsDroppedOn() async throws {
    let at = try await opened(["scan 4.jpg", "scan 5.jpg"])
    defer { at.page.close() }
    let ids = Dictionary(uniqueKeysWithValues: at.waiting.map { ($0.name, $0.id) })
    let (first, second) = (try #require(ids["scan 4.jpg"]), try #require(ids["scan 5.jpg"]))
    try at.page.drop(own: first, from: nil, on: at.one.name, at.model)
    try await until { at.files(at.one) == ["scan 4.jpg"] && at.waiting.count == 1 }
    try at.page.drop(own: second, from: nil, on: at.two.name, at.model)
    try await until { at.files(at.two) == ["scan 5.jpg"] }
    try at.page.drop(own: first, from: at.one.studentId, on: at.two.name, at.model)
    try await until { at.files(at.two) == ["scan 5.jpg", "scan 4.jpg"] }
    #expect(at.files(at.one).isEmpty)
    // One from the Finder, held over a student, is theirs whatever it is called.
    try at.page.drop(try file("\(at.two.name).jpg"), on: at.one.name)
    try await until { at.files(at.one) == ["\(at.two.name).jpg"] }
    #expect(at.files(at.two) == ["scan 5.jpg", "scan 4.jpg"])
  }

  @Test("C8: Move to… lists the rest of the class, and moves the file to the one chosen")
  func aFileMovesByItsMenu() async throws {
    let at = try await opened(["scan 4.jpg"])
    defer { at.page.close() }
    at.model.act { [id = at.waiting[0].id] in
      try await $0.fileDid(.move, fileId: id, to: at.one.studentId.rawValue)
    }
    try await until { at.files(at.one) == ["scan 4.jpg"] }
    var menu: NSMenu?
    try await until {
      menu = at.page.menu(with: at.two.name)
      return menu != nil
    }
    #expect(menu?.lines.contains(at.one.name) == false)
    menu?.choose(at.two.name)
    try await until { at.files(at.two) == ["scan 4.jpg"] && at.files(at.one).isEmpty }
  }

  @Test("H3 H4 H5 H6: Return places a waiting file only on the one student who fits, or the one the arrows are on")
  func returnPlacesAWaitingFileOnlyWithCertainty() async throws {
    let at = try await opened(["scan 4.jpg", "scan 5.jpg"])
    defer { at.page.close() }
    let find = Rules.AddWorkLabels.find
    func choose() async throws {
      try await until { at.page.spoken.canPress(Rules.AddWorkLabels.chooseStudent) }
      try at.page.spoken.press(Rules.AddWorkLabels.chooseStudent)
      try await until { at.page.box(find) != nil }
      at.page.type("", in: find)
    }
    try await choose()
    try at.page.key("\r", 36)
    try await Task.sleep(for: .milliseconds(300))
    #expect(at.waiting.count == 2)
    at.page.type("a", in: find)
    try await Task.sleep(for: .milliseconds(500))
    print(
      "DEBUG find", at.page.box(find)?.stringValue as Any, at.page.spoken.window.firstResponder as Any,
      at.page.spoken.words.suffix(40))
    try at.page.key("\r", 36)
    try await Task.sleep(for: .milliseconds(500))
    print(
      "DEBUG after", at.page.box(find)?.stringValue as Any, at.page.spoken.window.firstResponder as Any,
      at.waiting.count, at.page.spoken.words.suffix(12))
    try await at.page.shows("More than one student could fit. Choose one.")
    #expect(at.waiting.count == 2)
    at.page.type(at.two.name, in: find)
    try await Task.sleep(for: .milliseconds(300))
    try at.page.key("\r", 36)
    try await until { at.files(at.two).count == 1 && at.waiting.count == 1 }

    try await Task.sleep(for: .milliseconds(500))
    try await choose()
    let all = try await at.model.desk.door.rules.fitsTyped("")
    try await Task.sleep(for: .milliseconds(300))
    for _ in 0..<3 { try at.page.key("\u{F701}", 125) }
    try at.page.key("\u{F700}", 126)
    try at.page.key("\r", 36)
    try await until { at.waiting.isEmpty }
    #expect(at.model.page?.rows.first { $0.studentId == all[1].studentId }?.own.files.isEmpty == false)
  }

  @Test("L7 L9 L10 L15 W2: names typed on a scan's pieces go to those pieces, and the keyboard goes where it should")
  func namesTypedOnPiecesAreTheirs() async throws {
    let at = try await opened([])
    defer { at.page.close() }
    at.model.split(try file("pile.pdf"))
    try await until { at.model.shown?.scan?.split?.page.pieces.count == 3 }
    func piece(_ no: Int) -> Rules.PieceShown? { at.model.shown?.scan?.split?.page.pieces[no] }
    func name(_ no: Int) -> String { "Who is on piece \(no + 1)" }
    try await Task.sleep(for: .seconds(2))
    print(
      "DEBUG boxes",
      at.page.spoken.window.contentView!.all(NSTextField.self).filter(\.isEditable).map {
        ($0.accessibilityLabel() ?? "nil", $0.placeholderString ?? "", $0.frame, $0.isEnabled)
      })
    print(
      "DEBUG spoken", at.page.spoken.words.filter { $0.contains("piece") }, at.page.spoken.window.firstResponder as Any)
    try await until { at.page.box(name(0)) != nil }
    at.page.type(at.one.name, in: name(0))
    try await Task.sleep(for: .milliseconds(400))
    try at.page.key("\r", 36)
    try await until { piece(0)?.studentId == at.one.studentId }
    // On the next piece already: Tab takes the only one who fits, and Shift and Tab goes back.
    try await until { at.page.isIn(name(1)) }
    at.page.type(at.two.name, in: name(1))
    try await Task.sleep(for: .milliseconds(400))
    try at.page.key("\t", 48)
    try await until { piece(1)?.studentId == at.two.studentId && at.page.isIn(name(2)) }
    // Letters left behind name nobody.
    at.page.type(at.one.name, in: name(2))
    try await Task.sleep(for: .milliseconds(400))
    try at.page.key("\u{1B}", 53)
    try at.page.key("\u{19}", 48, .shift)
    try await until { at.page.isIn(name(1)) }
    #expect(piece(2)?.studentId == nil && piece(0)?.studentId == at.one.studentId)
    // ↓ goes to the piece's first page, → to its turn, and ↑ from the first back to the name.
    try at.page.key("\u{F701}", 125)
    try await until { !at.page.isIn(name(1)) }
    try at.page.key("\u{F703}", 124)
    try at.page.key(" ", 49)
    try await until { at.model.shown?.scan?.split?.turning.isEmpty == false }
    try at.page.key("\u{F700}", 126)
    try at.page.key("\u{F700}", 126)
    try await until { at.page.isIn(name(1)) }
    // With no list open, Escape leaves the scan, which asks: names have been given.
    try at.page.key("\u{1B}", 53)
    try await until { at.model.leaving != nil }
    at.model.answer(try #require(at.model.leaving), false)
    #expect(piece(1)?.studentId == at.two.studentId)
  }
}

/// A drag as AppKit tells a window of it.
private final class HeldDrag: NSObject, NSDraggingInfo {
  let draggingPasteboard = NSPasteboard(name: NSPasteboard.Name(UUID().uuidString))
  let draggingLocation: NSPoint
  weak var draggingDestinationWindow: NSWindow?
  let draggingSourceOperationMask: NSDragOperation = [.copy, .move, .generic]
  let draggedImageLocation = NSPoint.zero
  let draggedImage: NSImage? = nil
  let draggingSource: Any? = nil
  let draggingSequenceNumber = Int.random(in: 1...1_000_000)
  var draggingFormation = NSDraggingFormation.none
  var animatesToDestination = false
  var numberOfValidItemsForDrop = 1
  let springLoadingHighlight = NSSpringLoadingHighlight.none

  init(at place: NSPoint, in window: NSWindow) { (draggingLocation, draggingDestinationWindow) = (place, window) }
  func slideDraggedImage(to screenPoint: NSPoint) {}
  func resetSpringLoading() {}
  func enumerateDraggingItems(
    options: NSDraggingItemEnumerationOptions, for view: NSView?, classes: [AnyClass],
    searchOptions: [NSPasteboard.ReadingOptionKey: Any],
    using block: (NSDraggingItem, Int, UnsafeMutablePointer<ObjCBool>) -> Void
  ) {}
}

extension PageInWindow {
  fileprivate func drop(own id: String, from: Door.StudentId?, on name: String, _ model: AddWorkModel) throws {
    _ = WorkDrop.hold(id, from: from, in: model)
    try drop(on: name) { _ = $0.setData(Data(), forType: NSPasteboard.PasteboardType(WorkDrop.own.identifier)) }
  }

  fileprivate func drop(_ file: URL, on name: String) throws {
    try drop(on: name) { _ = $0.writeObjects([file as NSURL]) }
  }

  private func drop(on name: String, _ put: (NSPasteboard) -> Void) throws {
    let window = spoken.window
    let box = try #require(spoken.places(of: name).max { $0.width < $1.width })
    let place = window.convertPoint(fromScreen: NSPoint(x: box.midX, y: box.midY))
    let drag = HeldDrag(at: place, in: window)
    drag.draggingPasteboard.clearContents()
    put(drag.draggingPasteboard)
    let content = try #require(window.contentView)
    let takers = content.all(NSView.self, where: { !$0.registeredDraggedTypes.isEmpty })
      .filter { $0.convert($0.bounds, to: nil).contains(place) }
    for taker in takers.reversed() {
      guard taker.draggingEntered(drag) != [] || taker.draggingUpdated(drag) != [] else { continue }
      #expect(taker.prepareForDragOperation(drag) && taker.performDragOperation(drag))
      taker.concludeDragOperation(drag)
      return
    }
    Issue.record("Nothing under \(name) takes it")
  }

  /// The menu with this line in it.
  fileprivate func menu(with line: String) -> NSMenu? {
    let willShow = NSSelectorFromString("popUpButtonCell:willShowMenu:")
    for button in spoken.window.contentView?.all(NSPopUpButton.self) ?? [] {
      _ = button.menu?.delegate?.perform(willShow, with: button.cell, with: button.menu)
      if button.menu?.lines.contains(line) == true { return button.menu }
    }
    return nil
  }

  fileprivate func box(_ name: String) -> NSTextField? {
    spoken.window.contentView?.all(NSTextField.self).first { $0.accessibilityLabel() == name }
  }
  fileprivate func isIn(_ name: String) -> Bool { box(name)?.currentEditor() != nil }

  /// Types in the box, over what is there.
  fileprivate func type(_ words: String, in name: String) {
    if !isIn(name) { spoken.window.makeFirstResponder(box(name)) }
    let editor = box(name)?.currentEditor() as? NSTextView
    #expect(editor != nil, "\(name) takes no keyboard")
    editor?.insertText(
      words, replacementRange: NSRange(location: 0, length: ((editor?.string ?? "") as NSString).length))
  }

  /// A key, as the app hands it to the window it is for: one that isn't in front gets none from the app itself.
  fileprivate func key(_ letters: String, _ code: UInt16, _ held: NSEvent.ModifierFlags = []) throws {
    spoken.window.sendEvent(
      try #require(
        NSEvent.keyEvent(
          with: .keyDown, location: .zero, modifierFlags: held, timestamp: ProcessInfo.processInfo.systemUptime,
          windowNumber: spoken.window.windowNumber, context: nil, characters: letters,
          charactersIgnoringModifiers: letters, isARepeat: false, keyCode: code)))
  }
}

extension NSView {
  fileprivate func all<Part: NSView>(_ part: Part.Type, where isWanted: (Part) -> Bool) -> [Part] {
    ((self as? Part).map { isWanted($0) ? [$0] : [] } ?? []) + subviews.flatMap { $0.all(part, where: isWanted) }
  }
}
