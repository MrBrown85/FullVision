import css from './Parts.module.css';

/** HTTPS://FULLVISION.CA/S, the student page's address and nothing else: no card's code is ever on a report. The same
 * squares as today's (teacher/report-student-page.ts), which its test makes again. */
const SQUARES = `111111100101101111111 100000100100001000001 101110101011001011101 101110100101101011101
  101110100101001011101 100000100110001000001 111111101010101111111 000000001011000000000 111011111011011000100
  001110010000011011111 100100101001001110000 010010010101101000000 001011110101011010001 000000001110100100001
  111111101001000101100 100000101011010110001 101110101001111010100 101110100101000000010 101110101011100100001
  100000101110100001011 111111101001010101001`.split(/\s+/);

const PATH = SQUARES.flatMap((row, y) =>
  row.split('').map((square, x) => (square === '1' ? `M${x + 1},${y + 1}h1v1h-1z` : '')),
).join('');

export const StudentPageCode = () => (
  <svg
    className={css['code']}
    viewBox={`0 0 ${SQUARES.length + 2} ${SQUARES.length + 2}`}
    shapeRendering="crispEdges"
    role="img"
    aria-label="QR code for the Student Page"
  >
    <path fill="CanvasText" d={PATH} />
  </svg>
);
