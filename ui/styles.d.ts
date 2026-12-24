import 'react';

/** A part's own values for its styles: `style={{ '--rubric': '560px' }}`. */
declare module 'react' {
  interface CSSProperties {
    readonly [name: `--${string}`]: string | number | undefined;
  }
}
