/* The competency-to-skill table: what a competency is called in a comment, for each kind of class. */
import { withNames } from './skill-names.ts';
import { MORE_SKILLS } from './skill-table-more.ts';

/* The competency-to-skill table, per kind of class: a competency's label
   (as the report names it) matched in order, first match wins, to one
   skill in plain words. `skill` finishes "Next, {he} can …", so it starts
   with a verb and names no competency. A label nothing matches has no
   skill, and the comment never falls back to the bare label. */
export const SKILLS: Record<string, (CbSkillRow & { match: RegExp })[]> = {
  socials: [
    {
      key: 'ethical',
      name: 'Ethical Judgment',
      match: /ethical|judg/i,
      skill: 'judge a past event fairly, by what people knew then',
    },
    {
      key: 'significance',
      name: 'Significance',
      match: /signific/i,
      skill: 'explain why an event mattered and who it affected',
    },
    {
      key: 'perspective',
      name: 'Perspective',
      match: /perspective/i,
      skill: 'judge a source by who created it and why',
    },
    {
      key: 'cause',
      name: 'Cause and Consequence',
      match: withNames(/cause|consequence|effect/i, [
        'Factor Interactions',
        'Impact on People',
        'Theory Impacts',
        'Theory Origins',
      ]),
      skill: 'explain the causes and results of an event',
    },
    {
      key: 'continuity',
      name: 'Continuity and Change',
      match: withNames(/continuity|change|patterns and trends/i, ['Patterns & Trends']),
      skill: 'explain what changed over time and what stayed the same',
    },
    {
      key: 'evidence',
      name: 'Evidence',
      match: /evidence|source|cite|accounts/i,
      skill: 'support each claim with evidence from a source',
    },
    {
      key: 'inquiry',
      name: 'Inquiry',
      match: /inquiry/i,
      skill: 'ask a clear question and gather sources to answer it',
    },
  ],
  science: [
    {
      key: 'evaluating',
      name: 'Evaluating',
      match: withNames(/evaluat/i, [
        'Assumptions & Bias',
        'Method Improvement',
        'Method Reflection',
        'Sources of Error',
      ]),
      skill: 'judge how reliable results are and how to improve the method',
    },
    {
      key: 'questioning',
      name: 'Questioning and Predicting',
      match: withNames(/question|predict|curiosity/i, ['Hypotheses', 'Observation']),
      skill: 'ask a testable question and make a prediction',
    },
    {
      key: 'planning',
      name: 'Planning and Conducting',
      match: withNames(/plan|conduct|investigat/i, ['Accuracy & Precision', 'Variable Control']),
      skill: 'plan a fair test and record measurements carefully',
    },
    {
      key: 'processing',
      name: 'Processing and Analyzing',
      match: withNames(/process|analy[sz]|data|graph|pattern/i, ['Cause & Effect', 'Drawing Conclusions']),
      skill: 'describe the pattern in the data and what it shows',
    },
    {
      key: 'applying',
      name: 'Applying and Innovating',
      match: withNames(/appl[yi]|innovat/i, [
        'Finding Solutions',
        'Idea Generation',
        'Solution Strategies',
        'Transfer of Learning',
      ]),
      skill: 'apply a science idea to a problem in daily life',
    },
    {
      key: 'communicating',
      name: 'Communicating',
      match: withNames(/communicat/i, ['Scientific Argument', 'Sharing Findings']),
      skill: 'explain results clearly, using science words and a labelled graph',
    },
  ],
  math: [
    {
      key: 'communicating',
      name: 'Communicating and Representing',
      match: /communicat|represent/i,
      skill: 'show each step of a solution so someone else can follow it',
    },
    {
      key: 'connecting',
      name: 'Connecting and Reflecting',
      match: withNames(/connect|reflect/i, ['Supporting Choices']),
      skill: 'connect a math idea to a real situation',
    },
    {
      key: 'reasoning',
      name: 'Reasoning and Modelling',
      match: withNames(/reason|model|logic|pattern|thinking/i, ['Justification']),
      skill: 'explain why a method works, not just the steps',
    },
    {
      key: 'solving',
      name: 'Understanding and Solving',
      match: /understand|solv|strateg|problem/i,
      skill: 'choose a strategy for a new problem and check the answer',
    },
    // The sub-skills a grade 8–12 math teacher names (lane H, Nov 1),
    // after the four strands: a label main already routed keeps its
    // skill; these catch only what fell through.
    {
      key: 'estimating',
      name: 'Estimating',
      match: /estimat|mental math|reasonabl|number sense/i,
      skill: 'estimate the answer first and use the estimate to check the result',
    },
    {
      key: 'patterns',
      name: 'Sequences and Rules',
      match: /sequence|puzzle|conjecture|generali[sz]|\brules?\b/i,
      skill: 'find the rule in a pattern and predict the next case',
    },
    {
      key: 'graphs',
      name: 'Graphs and Tables',
      match: /\bgraph|table|diagram|chart|plot/i,
      skill: 'show numbers in a graph or table and explain its shape',
    },
    {
      key: 'notation',
      name: 'Notation and Units',
      match: /notation|symbol|equation|formula|algebra|expression|\bunits?\b/i,
      skill: 'write each line of math with the right symbols, signs and units',
    },
    {
      key: 'wordProblems',
      name: 'Real-World Applications',
      match: /word problem|real.?world|real.?life|applied|applications? (to|of|in)|everyday|situation/i,
      skill: 'write a word problem as an equation and explain the answer',
    },
    {
      key: 'procedures',
      name: 'Procedures',
      match: /procedur|fluenc|accura|calculat|operation|arithmetic|computation|basic skill/i,
      skill: 'follow each step of a procedure in order and check the arithmetic',
    },
  ],
  ela: [
    {
      key: 'conventions',
      name: 'Conventions',
      match: /convention|spelling|grammar/i,
      skill: 'check the spelling and punctuation in a final copy',
    },
    {
      key: 'revising',
      name: 'Revising',
      match: /revis|refin/i,
      skill: 'revise a draft so each idea is clear and in order',
    },
    {
      key: 'speaking',
      name: 'Exchanging Ideas',
      match: withNames(/exchang|speak|oral|discuss|listen/i, ['Media Collaboration']),
      skill: 'share an idea in discussion and respond to what others say',
    },
    {
      key: 'information',
      name: 'Accessing Information',
      match: withNames(/access|information|research/i, ['Source Citation', 'Rights & Protocols']),
      skill: 'find information in a reliable source and name where it was found',
    },
    {
      key: 'reading',
      name: 'Comprehend and Connect',
      match: withNames(/comprehen|read|respond|text|literary|literature|analy[sz]/i, [
        'Influence of Place',
        'Story & Tradition',
        'Language & Worldview',
        'Techniques & Devices',
        'New Media Techniques',
        'Media Techniques',
      ]),
      skill: 'support an idea about a text with details from it',
    },
    {
      key: 'thinking',
      name: 'Thinking Critically',
      match: withNames(/critical|thinking/i, ['Idea Exploration', 'Opinion & Evidence', 'Personal Response']),
      skill: 'explain a view of a text and give reasons for it',
    },
    {
      key: 'writing',
      name: 'Create and Communicate',
      match: withNames(/writ|compos|creat|communicat/i, ['Multimedia Design']),
      skill: 'plan a piece of writing before drafting it',
    },
  ],
  arts: [
    {
      key: 'reflecting',
      name: 'Reason and Reflect',
      match: withNames(/reason|reflect|critique|critical|analy[sz]|evaluat|judg/i, [
        'Artist Motivations',
        'Dance Interpretation',
        'Describing Art',
        'Interpretation',
        'Interpreting Art',
        'Responding to Art',
        'Selection Design',
        'Structure & Form',
        'Material Choices 2',
        'Dance Vocabulary',
        'Linking Experiences',
        'Props & Technology',
        'Musical Vocabulary',
      ]),
      skill: 'explain the choices in a piece and what they add',
    },
    {
      key: 'creating',
      name: 'Explore and Create',
      match: withNames(/explor|creat|compos|experiment|express/i, [
        'Idea Generation',
        'Improvisation',
        'Combining Genres',
        'Musical Ideas',
        'Choreographic Device',
        'Dialogue & Action',
        'Words & Action',
        'Voice & Style',
        'Script Innovation',
        'Design Innovation',
        'Movement Interplay',
        'Resolving Challenges',
        'Orchestration',
        'Production Design',
      ]),
      skill: 'try more than one idea before choosing one to develop',
    },
    {
      key: 'communicating',
      name: 'Communicate and Document',
      match: withNames(/communicat|document|present|perform|shar|exhibit/i, [
        'Ideas & Emotions',
        'Ideas & Perspectives',
        'Thoughts & Emotions',
        'Meaning & Emotion',
        'Cultural Identity',
        'Personal Voice',
        'Responding to Issues',
        'Global Issues',
        'Choreographic Intent',
        'Specialized Language',
        'Personal Insights',
        'Audience & Venue',
        'Personal Narrative',
        'Cross-Cultural Work',
      ]),
      skill: 'present work and explain the ideas behind it',
    },
    {
      key: 'connecting',
      name: 'Connect and Expand',
      match: withNames(/connect|expand|context|tradition/i, [
        'Ways of Knowing',
        'Culture & Society',
        'Cultural Influences',
        'Music & Change',
        'Music & Issues',
        'Impact of Drama',
        'Land & Resources',
        'Place & Time',
        'Aesthetic Experience',
        'Dramatic Experience',
        'Canadian Film & TV',
        'Global Film & TV',
        'Artist Contributions',
        'Dance Innovators',
        'Meaningful Works',
      ]),
      skill: 'connect a piece to the time and place that made it',
    },
    {
      key: 'technique',
      name: 'Technique',
      match: withNames(/techni|skill|rehears|practi/i, [
        'Core & Turnout',
        'Movement Awareness',
        'Somatic Approaches',
        'Musicianship',
        'Dance Forms',
        'Specialization',
        'Gestural Vocabulary',
        'Body as Instrument',
      ]),
      skill: 'practise one hard technique until it is steady',
    },
    // Dance, drama, music, visual arts and photography sub-skills (lane
    // H, Nov 1), after the strands, each pattern narrow enough that a
    // Dance, Photo or Film course is not swept into one skill.
    {
      key: 'planning',
      name: 'Planning a Piece',
      match: withNames(
        /plan(ning)? (a|the|each) (piece|work|composition|project)|sketch\b|thumbnail|storyboard|outline|brainstorm/i,
        ['Production Planning', 'Production'],
      ),
      skill: 'plan a piece with a sketch or outline before the final version',
    },
    {
      key: 'revising',
      name: 'Using Feedback',
      match: /revis|feedback|refin|improve\b|edit(ing)? (a|the) draft/i,
      skill: 'use feedback on a draft to change one part of the piece',
    },
    {
      key: 'elements',
      name: 'Elements and Principles',
      match: withNames(
        /element|principle|colou?r|\bline\b|shape|texture|rhythm|dynamics|\btempo\b|pitch|harmony|melody/i,
        ['Genre Qualities'],
      ),
      skill: 'name the elements used in a piece and the effect of each',
    },
    {
      key: 'performing',
      name: 'Ensemble and Stage',
      match: withNames(/\bstage|ensemble(?! heritage)|\bchoir|\bband\b|\bacting|repertoire|instrument/i, [
        'Movement Phrases',
        'Motifs & Phrases',
        'Choreographic Works',
      ]),
      skill: 'rehearse a part until the whole piece runs without stopping',
    },
    {
      key: 'notation',
      name: 'Reading Notation',
      match: withNames(/notation|sight-?read|read(ing)? music|music theory|\bscore\b|\bscales?\b(?= and| on)/i, [
        'Musical Symbols',
      ]),
      skill: 'read written music and play or clap it in time',
    },
    {
      key: 'camera',
      name: 'Camera and Light',
      match: /camera|lens|exposure|shutter|framing|\bfocus|\bshot\b/i,
      skill: 'control the light and framing before each photo or shot',
    },
    {
      key: 'documenting',
      name: 'Process Journal',
      match: /portfolio|artist statement|journal|sketchbook|process record/i,
      skill: 'record each stage of a piece and note what changed',
    },
  ],
  ...MORE_SKILLS,
};
