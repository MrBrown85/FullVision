import FullVisionKit
import StudentAPI

// The server's writing, and the Kit's: the same members, so each converts to the other where the app asks the server
// or hears from it.

extension WritingRun {
  init(_ wire: WireWritingRun) {
    self.init(x: wire.x, b: wire.b, i: wire.i, u: wire.u, sup: wire.sup, sub: wire.sub, h: wire.h, a: wire.a)
  }

  var wire: WireWritingRun { WireWritingRun(x: x, b: b, i: i, u: u, sup: sup, sub: sub, h: h, a: a) }
}

extension WritingItem {
  init(_ wire: WireWritingItem) { self.init(c: wire.c.map(WritingRun.init), lvl: wire.lvl) }

  var wire: WireWritingItem { WireWritingItem(c: c.map(\.wire), lvl: lvl) }
}

extension WritingBlock {
  init(_ wire: WireWritingBlock) {
    self.init(
      t: wire.t, c: wire.c?.map(WritingRun.init), items: wire.items?.map(WritingItem.init),
      rows: wire.rows?.map { $0.map(WritingItem.init) })
  }

  var wire: WireWritingBlock {
    WireWritingBlock(t: t, c: c?.map(\.wire), items: items?.map(\.wire), rows: rows?.map { $0.map(\.wire) })
  }
}

extension WritingBody {
  init(_ wire: WireWritingBody) { self.init(v: wire.v, blocks: wire.blocks.map(WritingBlock.init)) }

  var wire: WireWritingBody { WireWritingBody(v: v, blocks: blocks.map(\.wire)) }
}

extension Draft {
  init(body: WritingBody, rev: Int) { self.init(body: body.wire, rev: rev) }

  /// The draft's writing, in the Kit's type.
  var writing: WritingBody { WritingBody(body) }
}
