declare module 'react' {
  interface CSSProperties {
    '--columns'?: string;
    /** How large the paper is shown, for what is drawn on it as large as on any page. */
    '--zoom'?: number;
    /** A rubric's type. */
    '--rubric-type'?: string | undefined;
    /** How black a level's bar is. */
    '--step'?: number | undefined;
  }
}

/** Which of a part's rows go on this side: from the first up to, not with, the last. `turn`: where its right column starts. */
export interface Cut {
  readonly from: number;
  readonly to: number;
  readonly turn?: number | undefined;
}

export const WHOLE: Cut = { from: 0, to: Infinity };

export const within = <T>(lines: readonly T[], { from, to }: Cut): readonly T[] => lines.slice(from, to);
