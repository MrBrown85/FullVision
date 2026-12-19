import StudentAPI
import SwiftUI
import UIKit

/// A table in Write It Here: a grid of cells in a sheet, from Apple's own Grid and text fields. The writing holds it as a
/// picture of the grid (TableMark), which opens here from Table on the bar or Edit Table in the menu.
struct TableEditor: View {
  @State var cells: [[String]]
  let isNew: Bool
  let done: ([[String]]?) -> Void
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    NavigationStack {
      ScrollView([.horizontal, .vertical]) {
        Grid(horizontalSpacing: 0, verticalSpacing: 0) {
          ForEach(cells.indices, id: \.self) { row in
            GridRow {
              ForEach(cells[row].indices, id: \.self) { column in
                TextField(row == 0 ? "Heading" : "", text: $cells[row][column], axis: .vertical)
                  .fontWeight(row == 0 ? .semibold : .regular)
                  .padding(10)
                  .frame(width: 150, alignment: .topLeading)
                  .frame(minHeight: 44, maxHeight: .infinity, alignment: .topLeading)
                  .border(Color(uiColor: .separator), width: 0.5)
                  .accessibilityLabel("Row \(row + 1), column \(column + 1)")
              }
            }
          }
        }
        .padding(16)
      }
      .defaultScrollAnchor(.topLeading)
      .background(Color(uiColor: .systemBackground))
      .navigationTitle(isNew ? "New Table" : "Table")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) { Button("Cancel", role: .cancel) { finish(nil) } }
        ToolbarItem(placement: .confirmationAction) { Button("Done") { finish(cells) }.fontWeight(.semibold) }
        ToolbarItemGroup(placement: .bottomBar) { changes }
      }
    }
  }

  @ViewBuilder private var changes: some View {
    Button("Add Row") { cells.append(Array(repeating: "", count: columns)) }
      .disabled(cells.count >= 100)
    Button("Add Column") { cells = cells.map { $0 + [""] } }
      .disabled(columns >= 20)
    Spacer()
    Menu("More", systemImage: "ellipsis") {
      Button("Delete Last Row", systemImage: "minus") { cells.removeLast() }.disabled(cells.count <= 1)
      Button("Delete Last Column", systemImage: "minus") { cells = cells.map { Array($0.dropLast()) } }
        .disabled(columns <= 1)
      if !isNew { Button("Delete Table", systemImage: "trash", role: .destructive) { finish([]) } }
    }
  }

  private var columns: Int { cells.first?.count ?? 0 }

  private func finish(_ cells: [[String]]?) {
    done(cells)
    dismiss()
  }
}

extension Editing {
  /// The table at a place in the writing, and where it is.
  func table(at location: Int) -> (mark: TableMark, at: Int)? {
    guard let view, view.textStorage.length > 0 else { return nil }
    let paragraph = (view.textStorage.string as NSString).paragraphRange(
      for: NSRange(location: min(location, view.textStorage.length - 1), length: 0))
    var found: (TableMark, Int)?
    view.textStorage.enumerateAttribute(.attachment, in: paragraph) { mark, at, stop in
      if let mark = mark as? TableMark { (found, stop.pointee) = ((mark, at.location), true) }
    }
    return found
  }

  /// Opens the table the caret is in, or a new two-by-two one to put there.
  func tableTapped() {
    guard let view, let host = view.window?.rootViewController?.topmost else { return }
    let found = table(at: view.selectedRange.location)
    let cells = found?.mark.rows.map { $0.map { $0.c.map(\.x).joined() } } ?? [["", ""], ["", ""]]
    let sheet = UIHostingController(
      rootView: TableEditor(cells: cells, isNew: found == nil) { [weak self] cells in
        guard let self, let cells else { return }
        if let found { self.change(found, to: cells) } else { self.insert(cells) }
      })
    host.present(sheet, animated: true)
  }

  private func drawn(_ cells: [[String]], keeping old: [[WritingItem]] = []) -> NSAttributedString {
    let mark = TableMark()
    mark.rows = cells.enumerated().map { row, line in
      line.enumerated().map { column, text in
        let had = row < old.count && column < old[row].count ? old[row][column] : nil
        if let had, had.c.map(\.x).joined() == text { return had }
        return WritingItem(c: text.isEmpty ? [] : [WritingRun(x: text)])
      }
    }
    RichText.draw(mark, width: width)
    let table = NSMutableAttributedString(attachment: mark)
    table.addAttributes(RichText.base("p"), range: NSRange(location: 0, length: table.length))
    return table
  }

  private func change(_ found: (mark: TableMark, at: Int), to cells: [[String]]) {
    let range = NSRange(location: found.at, length: 1)
    if cells.isEmpty {
      let whole = view.map { ($0.textStorage.string as NSString).paragraphRange(for: range) } ?? range
      replace(whole, with: NSAttributedString())
    } else {
      replace(range, with: drawn(cells, keeping: found.mark.rows))
    }
  }

  /// A new table on a line of its own, with a line after it to go on writing.
  private func insert(_ cells: [[String]]) {
    guard let view else { return }
    let text = view.textStorage.string as NSString
    let paragraph = text.paragraphRange(for: NSRange(location: view.selectedRange.location, length: 0))
    let words = text.substring(with: paragraph).trimmingCharacters(in: .newlines)
    let end = paragraph.location + paragraph.length - (text.substring(with: paragraph).hasSuffix("\n") ? 1 : 0)
    let at = words.isEmpty ? paragraph.location : end
    let line = NSAttributedString(string: "\n", attributes: RichText.base("p"))
    let piece = NSMutableAttributedString()
    if !words.isEmpty { piece.append(line) }
    piece.append(drawn(cells))
    if words.isEmpty || at >= text.length { piece.append(line) }
    replace(NSRange(location: at, length: 0), with: piece, select: NSRange(location: at + piece.length, length: 0))
  }
}
