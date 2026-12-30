/** What the comment engine drafts, as the sentences Write Comments keeps (features/reporting/model/rows.ts): a bank
    sentence with what it was drafted from, or a line of the class's. Once the engine is in (loadCommentEngine). */
import { bankRow, classRow, sentenceNamed } from '../../features/reporting/model/rows.ts';

export const rowsOfDraft = ({ sentences, provenance }, context) =>
  sentences.map((spoken, i) => {
    const { id, step, text, classLine } = spoken;
    const row = classLine ? classRow(step, text) : bankRow(sentenceNamed(id, context), context, step);
    return { ...row, text, drafted: text, spoken, rests: provenance[i] };
  });
