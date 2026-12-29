// An id for each kind of thing, so a class's id can't be handed over as a student's. Every id is made on the device and
// is the one the server keeps: there is no second, temporary kind.

declare const kind: unique symbol;
export type Id<K extends string> = string & { readonly [kind]: K };

export type ClassId = Id<'class'>;
/** A student in one class. */
export type StudentId = Id<'student'>;
/** Who a student is, the same in every class of one teacher's. */
export type PersonId = Id<'person'>;
export type AssessmentId = Id<'assessment'>;
export type CategoryId = Id<'category'>;
export type UnitId = Id<'unit'>;
/** One BC course of a class. A combined class has several. */
export type CourseId = Id<'course'>;
export type FolderId = Id<'folder'>;
export type CompetencyId = Id<'competency'>;
export type RubricId = Id<'rubric'>;
/** A row of a rubric. */
export type CriterionId = Id<'criterion'>;
/** A box to tick in a row. */
export type CheckboxId = Id<'checkbox'>;
export type QuestionId = Id<'question'>;
export type PassageId = Id<'passage'>;
/** Work handed in: one version of it. */
export type HandinId = Id<'handin'>;
export type FileId = Id<'file'>;
/** One mark a teacher made on a student's work. */
export type MarkupId = Id<'markup'>;
export type TryId = Id<'try'>;
/** A group students made. */
export type TeamId = Id<'team'>;
/** What one student's report says that isn't a mark. */
export type ReportId = Id<'report'>;
/** What was printed for one student. */
export type PrintedId = Id<'printed'>;
/** The reports printed together. */
export type CopyId = Id<'copy'>;
export type TeacherId = Id<'teacher'>;
/** What a teacher noticed about one student. */
export type ObservationId = Id<'observation'>;
export type FollowUpId = Id<'followup'>;
/** One student on one competency, beside their marks. */
export type ProgressId = Id<'progress'>;
export type SelfAssessmentId = Id<'selfassessment'>;
/** A reflection form students answer. */
export type FormId = Id<'form'>;
export type AskId = Id<'ask'>;
export type ReplyId = Id<'reply'>;
/** What a student said about their feedback. */
export type FeedbackId = Id<'feedback'>;
export type BulletinId = Id<'bulletin'>;
export type ReminderId = Id<'reminder'>;
export type NoSchoolId = Id<'noschool'>;
export type StickerId = Id<'sticker'>;
export type StarterId = Id<'starter'>;
export type SentenceId = Id<'sentence'>;
export type WordingId = Id<'wording'>;
export type PreferenceId = Id<'preference'>;
