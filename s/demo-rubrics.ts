/* Demo Mode's sample rubrics for Science 8 (s/app.ts, demoScience), in the server's shape: the lab report, back
   on the Cell Microscope Lab, and the Science Fair Proposal's, still to do, which See the Rubric shows before the
   work goes in. */

// One criterion of a sample rubric, in the server's shape, with what each of its four levels asks.
function demoCriterion(id: string, name: string, tagIds: string[], words: string[]) {
  var c: Record<string, unknown> = { id: id, name: name, weight: 1, tag_ids: tagIds, checks: [] };
  words.forEach(function (w: string, i: number) {
    c['level_' + (i + 1) + '_value'] = i + 1;
    c['level_' + (i + 1) + '_descriptor'] = w;
  });
  return c;
}

// The lab report, back on the Cell Microscope Lab.
function labRubric() {
  return {
    id: 'demo-rubric-lab',
    name: 'Lab Report',
    style: 'simple',
    // What each level asks, as the teacher wrote it: Your Feedback and The Whole Rubric show it.
    criteria: [
      demoCriterion(
        'demo-crit-method',
        'Method',
        ['demo-pc'],
        [
          'Lists a few of the steps.',
          'Lists the steps, with some out of order.',
          'Lists every step in order, so someone else could repeat it.',
          'Lists every step in order and says why each one matters.',
        ],
      ),
      demoCriterion(
        'demo-crit-drawing',
        'Labelled Drawing',
        ['demo-com'],
        [
          'Draws the cell.',
          'Draws the cell and labels some of its parts.',
          'Draws the cell and labels every part.',
          'Draws the cell to scale and labels every part.',
        ],
      ),
    ],
  };
}

// The Science Fair Proposal's, still to do.
function proposalRubric() {
  return {
    // On the Science Fair Proposal, still to do: See the Rubric shows it before the work goes in.
    id: 'demo-rubric-proposal',
    name: 'Science Fair Proposal',
    style: 'simple',
    criteria: [
      demoCriterion(
        'demo-crit-question',
        'Testable Question',
        ['demo-qp'],
        [
          'Asks a question.',
          'Asks a question that could be tested.',
          'Asks a question that can be tested, and says what will change and what will be measured.',
          'Asks a testable question and explains why its answer matters.',
        ],
      ),
      demoCriterion(
        'demo-crit-plan',
        'Plan',
        ['demo-pc'],
        [
          'Lists a few of the steps.',
          'Lists the steps, with some out of order.',
          'Lists every step in order, with the materials needed.',
          'Lists every step in order and says how the test is kept fair.',
        ],
      ),
    ],
  };
}

export function demoScienceRubrics() {
  return [labRubric(), proposalRubric()];
}

window.demoScienceRubrics = demoScienceRubrics; // bridge until the classic files that read it import it
