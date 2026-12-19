import Foundation
import StudentAPI

/// Group work for a real card: the pieces done One per Group (`group-work`), and Work Together (`team`, `team-start`,
/// `team-join`, `team-leave`, `team-remove`; supabase/functions/student-submit/team-routes.ts).
extension LiveServer {
  func groupWork(_ me: SignedIn) async throws(Refusal) -> GroupWorkReply {
    try await ask("group-work", ClassRequest(session: me.token, enrollment_id: me.enrollment))
  }
  func team(_ piece: String, _ change: TeamChange, _ me: SignedIn) async throws(Refusal) -> Team {
    var body = TeamRequest(session: me.token, enrollment_id: me.enrollment, assessment_id: piece)
    let route: String
    switch change {
    case .look: route = "team"
    case .start: route = "team-start"
    case .join(let code): (route, body.code) = ("team-join", code)
    case .leave: route = "team-leave"
    case .remove(let member): (route, body.member_id) = ("team-remove", member)
    }
    let reply: TeamReply = try await ask(route, body)
    return reply.team
  }
}
