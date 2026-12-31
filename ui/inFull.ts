/** IE's full name, for a grade that says it: "IE", "IE 46%", "1.9 · IE 46%". '' for any other. */
export const inFull = (grade: string): string => (/(^| · )IE( |$)/.test(grade) ? 'Insufficient Evidence' : '');
