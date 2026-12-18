// @ts-check
/* report-feedback-recording.js — a recording on a Feedback Pages card (docs/plans/audio-submissions-plan.md, call 9).
   A piece the student answered with a recording prints one line under its feedback, "Recording · 8:57 · 3 Parts",
   then the teacher's comments, each with its time and criterion, then the transcript the students sent with it, if
   they did. No QR code and no link: a printed page cannot play sound. Black and white only (reports.css, .fb-rec).
   A transcript the teacher made is for the teacher and never prints. Behind the 'recordings' flag: off, 
   forItem() gives null and html() gives ''.

   forItem(cid, student, aid): what ReportFeedback.forStudent puts on an item as `recording` when the student has
   one: { line, comments: [{ time, crit, text }], transcript: [{ time, text }] }, else null.
   html(recording): the block a card draws after its feedback, or ''. */
/** What a Feedback Pages card prints for a recording (forItem). */
export interface RfRecording {
  line: string;
  comments: { time: string; crit: string; text: string }[];
  transcript: { time: string; text: string }[];
}

export const ReportFeedbackRecording = (function () {
  'use strict';
  var W = window;

  function recOf(cid: string, aid: string, sid: string) {
    if (!W.BuildFlags || !W.BuildFlags.on('recordings') || !W.RecordingData || !W.RecordingModel) return null;
    var rec =
      W.AssignAudio && W.AssignAudio.recFor ? W.AssignAudio.recFor(cid, aid, sid) : W.RecordingData.of(cid, aid, sid);
    return rec && rec.parts && rec.parts.length ? rec : null;
  }

  /**
   * The names of the piece's criteria by id.
   **/
  function critNames(cid: string, aid: string) {
    var names: Record<string, string> = {};
    var a = (W.getAssessments(cid) || []).filter((x: FvAssessment) => x.id === aid)[0];
    var rubric = a && a.rubricId && W.getRubricById ? W.getRubricById(cid, a.rubricId) : null;
    ((rubric && rubric.criteria) || []).forEach((c: FvCriterion) => {
      names[String(c.id)] = String(c.name || '');
    });
    return names;
  }

  function lineOf(rec: Recording) {
    var RM = W.RecordingModel;
    var n = rec.parts.length;
    return 'Recording · ' + RM.fmt(RM.total(rec.parts)) + ' · ' + n + (n === 1 ? ' Part' : ' Parts');
  }

  function forPiece(cid: string, aid: string, sid: string, rec: Recording): RfRecording {
    var RM = W.RecordingModel;
    var names = critNames(cid, aid);
    var comments = (W.RecordingData.comments(cid, aid, sid) || [])
      .filter((c: RecComment) => c && String(c.text || '').trim())
      .sort((x: RecComment, y: RecComment) => x.at - y.at)
      .map((c: RecComment) => ({
        time: RM.fmt(c.at),
        crit: (c.crit && names[String(c.crit)]) || '',
        text: String(c.text).trim(),
      }));
    var t = rec.transcript && rec.transcript.by === 'students' ? rec.transcript : null;
    var lines = ((t && t.lines) || [])
      .filter((l: RecTranscript['lines'][number]) => l && String(l.text || '').trim())
      .map((l: RecTranscript['lines'][number]) => ({ time: RM.fmt(l.at), text: String(l.text).trim() }));
    return { line: lineOf(rec), comments: comments, transcript: lines };
  }

  /**
   * What a card prints for the student's recording of one piece, or null.
   **/
  function forItem(cid: string, student: FvStudent, aid: string) {
    var rec = student ? recOf(cid, aid, student.id) : null;
    return rec ? forPiece(cid, aid, student.id, rec) : null;
  }

  function html(rec: RfRecording | null | undefined) {
    if (!rec || !rec.line) return '';
    var e = W.esc;
    var comments = (rec.comments || [])
      .map(
        (c: RfRecording['comments'][number]) =>
          '<div class="fb-rec-row"><b>' +
          e(c.time) +
          '</b> ' +
          e(c.text) +
          (c.crit ? ' <span class="fb-tags">' + e(c.crit) + '</span>' : '') +
          '</div>',
      )
      .join('');
    var lines = (rec.transcript || [])
      .map(
        (l: RfRecording['transcript'][number]) =>
          '<div class="fb-rec-row"><b>' + e(l.time) + '</b> ' + e(l.text) + '</div>',
      )
      .join('');
    return (
      '<div class="fb-rec"><div class="fb-rec-line">' +
      e(rec.line) +
      '</div>' +
      comments +
      (lines ? '<div class="fb-rec-head">Transcript</div>' + lines : '') +
      '</div>'
    );
  }

  return { forItem: forItem, html: html };
})();

window.ReportFeedbackRecording = ReportFeedbackRecording; // bridge until the classic files that read it import it
