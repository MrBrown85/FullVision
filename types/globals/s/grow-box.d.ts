// What s/grow-box.js sets for other files to use, as the type check sees it.
declare var StudentGrowBox: {
  at(): number;
  grow(el: HTMLElement): void;
  growAll(list: ArrayLike<HTMLElement>, y?: number): void;
};
