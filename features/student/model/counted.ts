/** "1 score", "3 scores", and "1 competency", "3 competencies" with `many`. */
export const counted = (count: number, one: string, many = `${one}s`): string => `${count} ${count === 1 ? one : many}`;
