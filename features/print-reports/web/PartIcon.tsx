import type { ReactNode } from 'react';
import type { FeedbackKey, PartKey } from '../model/partList.ts';

const SQUARE = <rect x="2.5" y="3" width="11" height="10" rx="1.5" />;
const RING = <circle cx="8" cy="8" r="5.5" />;
const SAID = <path d="M3 3.5h10v7H7.5L4.5 13v-2.5H3z" />;
const PENCIL = <path d="M3 13l1-3 7-7 2 2-7 7z" />;
const PAGE = <rect x="3.5" y="2.5" width="9" height="11" rx="1.5" />;

/** The parts' own pictures, as today's panel draws them. */
const SHAPES: Readonly<Record<PartKey | FeedbackKey, ReactNode>> = {
  header: [SQUARE, <path key="1" d="M2.5 6.5h11" />],
  proficiency: <path d="M3 5h3M3 8h3M3 11h3M9 5h3M9 8h1M9 11h3" />,
  legend: [4, 8, 12].map(x => <circle key={x} cx={x} cy="8" r="1.4" />),
  assessments: <path d="M3 4h10M3 8h10M3 12h10" />,
  'category-summary': [SQUARE, <path key="1" d="M2.5 7h11M7 3v10" />],
  'course-grade': [RING, <circle key="1" cx="8" cy="8" r="2" />],
  'term-attendance': [SQUARE, <path key="1" d="M2.5 6.5h11M5.5 2v3M10.5 2v3" />],
  progress: <path d="M2.5 12l3.5-3.5 2.5 2 5-5.5" />,
  'next-steps': <path d="M3 8h9M9 4.5L12.5 8 9 11.5" />,
  'teacher-narrative': SAID,
  'self-assessment': <path d="M8 3a2.5 2.5 0 100 5 2.5 2.5 0 000-5zM3.5 13.5c.8-2.6 2.5-3.8 4.5-3.8s3.7 1.2 4.5 3.8" />,
  'learner-dimensions': [RING, <path key="1" d="M8 5v3l2 1.5" />],
  'student-reflection-learning': PENCIL,
  'student-reflection-habits': PENCIL,
  'text-block': <path d="M3.5 4h9M8 4v9" />,
  'student-page': [PAGE, <path key="1" d="M5.5 6h5M5.5 9h3" />],
  'parent-response': <path d="M2.5 9.5h11M3.5 3h9v4h-9zM4 12h8" />,
  rubrics: [SQUARE, <path key="1" d="M2.5 8h11M6.2 3v10M9.8 3v10" />],
  comments: [SAID, <path key="1" d="M5.5 6.5h5" />],
  observations: [PAGE, <path key="1" d="M6 6h4M6 9h4" />],
};

export const PartIcon = ({ of }: { readonly of: PartKey | FeedbackKey }) => (
  <svg
    width="13"
    height="13"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    {SHAPES[of]}
  </svg>
);
