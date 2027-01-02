import StudentAPI

/// What is in, and what is new: work that came back and has not been opened.
extension Session {
  var firstName: String { page?.reply.student.first_name ?? "" }

  /// What each piece takes and what is in. The page still opens without it, and it is asked for again at the next look.
  nonisolated func whatIsIn(_ server: any StudentServer, _ me: SignedIn) async -> WhatIsIn {
    async let work = try? server.work(me)
    async let feedback = try? server.feedback(me)
    async let groups = try? server.groupWork(me)
    return await WhatIsIn(work: work, feedback: feedback, groups: groups)
  }

  /// A blue dot: it came back and the student has not opened it.
  func isNew(_ piece: Piece) -> Bool {
    piece.stand == .back && piece.result.unseen && !piece.result.result.text.isEmpty && !opened.contains(piece.id)
  }
  var newCount: Int { page?.listed.filter(isNew).count ?? 0 }

  /// The student opened a piece's feedback. The teacher sees that they did.
  func open(_ piece: Piece) {
    guard let signedIn, piece.result.unseen, opened.insert(piece.id).inserted else { return }
    let server = server
    Task { try? await server.seen([piece.id], signedIn) }
    Task { await showOutside() }
  }
}
