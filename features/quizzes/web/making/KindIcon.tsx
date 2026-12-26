import type { QuizQuestionKind } from '../../../../data-api/quizMade.ts';

const DOTS = (
  <>
    <circle cx="3" cy="4" r="1.5" />
    <circle cx="3" cy="12" r="1.5" />
  </>
);

/** A passage's, and each kind of question's, as today's form draws them. */
const SHAPES: Readonly<Record<QuizQuestionKind | 'passage', React.ReactNode>> = {
  choice: (
    <>
      {DOTS}
      <path d="M7 4h7M7 12h7" />
    </>
  ),
  true_false: <path d="M1.5 8.5l2 2 3.5-4M10 5.5l4.5 4.5M14.5 5.5L10 10" />,
  number: <path d="M6 2.5l-1.5 11M11.5 2.5l-1.5 11M2.5 6h11M2 10.5h11" />,
  text: <path d="M2 4h12M2 8h12M2 12h7.5" />,
  short: (
    <path d="M3 5h10a1.5 1.5 0 0 1 1.5 1.5v3A1.5 1.5 0 0 1 13 11H3a1.5 1.5 0 0 1-1.5-1.5v-3A1.5 1.5 0 0 1 3 5zM4 8h4" />
  ),
  blanks: <path d="M1.5 6h3M11.5 6h3M1.5 11h6M6 6.5h4" />,
  match: (
    <>
      {DOTS}
      <circle cx="13" cy="4" r="1.5" />
      <circle cx="13" cy="12" r="1.5" />
      <path d="M4.5 4.5l7 7M4.5 11.5l7-7" />
    </>
  ),
  order: <path d="M6 3.5h8M6 8h8M6 12.5h8M2 2.5v3M1.5 10.5h1.5l-1.5 2.5h1.5" />,
  passage: (
    <path d="M8 4C6.5 3 4.5 2.5 2 2.5v10c2.5 0 4.5.5 6 1.5 1.5-1 3.5-1.5 6-1.5v-10C11.5 2.5 9.5 3 8 4zM8 4v10" />
  ),
};

export const KindIcon = ({ kind }: { readonly kind: keyof typeof SHAPES }) => (
  <svg
    aria-hidden="true"
    width="14"
    height="14"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {SHAPES[kind]}
  </svg>
);
