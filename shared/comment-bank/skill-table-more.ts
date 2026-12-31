/* The competency-to-skill table's rows for PE, ADST, Career and languages (./skill-table.ts has the rest). */
import { withNames } from './skill-names.ts';

export const MORE_SKILLS: Record<string, (CbSkillRow & { match: RegExp })[]> = {
  pe: [
    {
      key: 'safety',
      name: 'Safety',
      match: withNames(/safe|risk|injur/i, ['Emergency Response', 'Condition Monitoring']),
      skill: 'explain how to stay safe in an activity',
    },
    {
      key: 'wellbeing',
      name: 'Well-being',
      match: withNames(/well-?being|mental|health|wellness|nutrition/i, ['Lifestyle Analysis']),
      skill: 'describe one healthy choice and how it helps the body or mind',
    },
    {
      key: 'leading',
      name: 'Leadership',
      match: withNames(/lead|coach|social|community/i, ['Collaboration', 'Communication']),
      skill: 'encourage teammates and include others in an activity',
    },
    {
      key: 'fitness',
      name: 'Fitness',
      match: withNames(/fitness|active|activity|training|strength|cardio/i, ['Goal Reflection']),
      skill: 'set a fitness goal and track progress toward it',
    },
    {
      key: 'movement',
      name: 'Movement Skills',
      match: /skill|literacy|movement|develop|demonstrat/i,
      skill: 'practise a movement skill and use it in a game or activity',
    },
    // Physical literacy, healthy living, social and community health and
    // mental well-being sub-skills (lane H, Nov 1), after the five broad
    // ones. "strateg" alone is in every PHE competency's wording, so
    // only a game's strategy counts.
    {
      key: 'outdoor',
      name: 'Outdoor Education',
      match: /outdoor|land-based|wilderness|expedition|hik(e|ing)|camp(ing)?\b|navigat/i,
      skill: 'plan the route, the weather and the gear before an outdoor activity',
    },
    {
      key: 'strategy',
      name: 'Game Strategy',
      match: /game strateg|tactic|game sense|offen[cs]|defen[cs]|game plan/i,
      skill: 'read the play and move to open space before the pass',
    },
    {
      key: 'nutrition',
      name: 'Eating and Hydration',
      match: /\beating|\bdiet|hydrat|sleep|food choice/i,
      skill: 'plan the food and water an active day needs',
    },
    {
      key: 'relationships',
      name: 'Relationships and Consent',
      match: /relationship|consent|respect|bully|conflict|friend/i,
      skill: 'describe what a healthy relationship looks like and where to find help',
    },
    {
      key: 'substances',
      name: 'Substance Use',
      match: /substance|\bdrug|alcohol|vap(e|ing)|tobacco|addict|cannabis/i,
      skill: 'explain a substance’s risks and practise a way to say no',
    },
    {
      key: 'pacing',
      name: 'Endurance and Pacing',
      match: /endur|pacing|\bpace\b|aerobic|stamina|\brun(ning)?\b/i,
      skill: 'hold an even pace for the whole run',
    },
    {
      key: 'stress',
      name: 'Managing Stress',
      match: /stress|anxiety|coping|emotion|resilien|mindful|self-?regulat/i,
      skill: 'use one way to lower stress before a test or game',
    },
  ],
  adst: [
    {
      key: 'testing',
      name: 'Testing',
      match: withNames(/test|prototyp|evaluat|iterat|feedback|revision/i, [
        'Critique Application',
        'Critique Editing',
        'Results Application',
        'Idea Decisions',
        'Procedure Changes',
      ]),
      skill: 'test a prototype and use the results to improve it',
    },
    {
      key: 'sharing',
      name: 'Sharing',
      match: withNames(/shar|present|document|portfolio|communicat/i, [
        'Process Reflection',
        'New Possibilities',
        'Concept Extensions',
        'Outcome Format',
      ]),
      skill: 'explain how a project was made and what could be improved',
    },
    {
      key: 'tools',
      name: 'Tools and Technologies',
      match: /tool|technolog|software|cad\b|digital|program|code|equipment/i,
      skill: 'choose the right tool or program for each project step',
    },
    {
      key: 'designing',
      name: 'Designing',
      match: /plan|design|ideat|defin|context/i,
      skill: 'plan a design with a sketch and measurements before making it',
    },
    {
      key: 'making',
      name: 'Making',
      match: /mak|construct|build|fabricat|finish|techniqu|weld|cook|prep/i,
      skill: 'use tools safely and carefully to finish a project',
    },
    // Every ADST course family (lane H, Nov 1): foods, textiles, woodwork
    // and metalwork, drafting, coding, business, media, plus safety,
    // materials and teamwork on a build. After the five broad ones, so a
    // label main already routed keeps its skill.
    {
      key: 'safety',
      name: 'Safety',
      match: /safe|hazard|sanitation|hygiene|whmis|\bppe\b/i,
      skill: 'follow every safety step before and while using a tool or machine',
    },
    {
      key: 'foodPrep',
      name: 'Recipes and Kitchen Skills',
      match: withNames(/recipe|knife|kitchen|meal prep|culinary|bak(e|ing)\b|food prep|mise en place|plating/i, [
        'Food Creation',
      ]),
      skill: 'follow a recipe in order, measuring each ingredient and timing each step',
    },
    {
      key: 'sewing',
      name: 'Sewing and Textiles',
      match: /\bsew|knit|textile|garment|stitch|fabric\b|pattern|fashion|cloth/i,
      skill: 'read a pattern and sew each seam in the order it gives',
    },
    {
      key: 'fabricating',
      name: 'Cutting and Joining',
      match:
        /woodwork|metalwork|joinery|\bjoin|cutting(?!-edge)|machin(e|ing)\b(?! learning)|lathe|\bmill|\bsaw\b|drill|cabinet|furniture|\bforming/i,
      skill: 'measure and cut each piece to the plan before joining it',
    },
    {
      key: 'drafting',
      name: 'Drafting',
      match: /draft|drawing|sketch|blueprint|orthographic|isometric|dimension|technical draw/i,
      skill: 'draw a plan to scale with every measurement labelled',
    },
    {
      key: 'coding',
      name: 'Coding',
      match: /\bcod(e|ing)\b|programm|algorithm|debug|script|robot|microcontroller|javascript|html|css/i,
      skill: 'test a program in small parts and fix each error',
    },
    {
      key: 'media',
      name: 'Media and Graphics',
      match: /(?<!social )media|video|animat|graphic|typograph|page layout|\bweb|multimedia|podcast|audio|brand/i,
      skill: 'plan and edit a media piece with one audience in mind',
    },
    {
      key: 'business',
      name: 'Business',
      match:
        /business|market|entrepreneur|account|financ(?!.*(family|consumer))|budget|customer|sales|e-?commerce|enterprise|\bcost/i,
      skill: 'explain who a product is for and what its price covers',
    },
    {
      key: 'materials',
      name: 'Material Selection',
      match:
        /material (science|selection|propert)|select(ing)? [\w ]*materials|fibre|fiber|\bstock\b|ingredient|lumber/i,
      skill: 'choose the right material for a job and say why',
    },
    {
      key: 'collaborating',
      name: 'Teamwork',
      match: /collaborat|\bteam|\bgroup|cooperat|partner/i,
      skill: 'share the work in a group build and follow the agreed plan',
    },
  ],
  career: [
    {
      key: 'self',
      name: 'Self-Awareness',
      match: withNames(/self|awareness|worldview|identity|personal/i, [
        'Using Strengths',
        'Sharing Strengths',
        'Skills Assessment',
        'Transferable Skills',
      ]),
      skill: 'name personal strengths and connect them to a future goal',
    },
    {
      key: 'connecting',
      name: 'Connections',
      match: withNames(/connect|interact|mentor|network|experience|workplace|reflect/i, [
        'Problem Solving',
        'Learning Highlights',
      ]),
      skill: 'reflect on a work or volunteer experience and what it taught',
    },
    {
      key: 'exploring',
      name: 'Exploring Careers',
      match: withNames(/explor|career|possibilit/i, ['Work Placements']),
      skill: 'research one career path and what it requires',
    },
    {
      key: 'planning',
      name: 'Planning',
      match: withNames(/plan|life/i, ['Preferred Futures', 'Skill Development']),
      skill: 'set a goal for after school and the steps toward it',
    },
    // Career Life Education sub-skills (lane H, Nov 1), after the four
    // broad ones.
    {
      key: 'influences',
      name: 'Influences on Decisions',
      match: /influenc|examin|decision|\bvalues?\b|role model|\bmedia/i,
      skill: 'explain how family, friends and media shape a choice about the future',
    },
    {
      key: 'interview',
      name: 'Résumés and Interviews',
      match: /r[ée]sum|interview|cover letter|job search|job application|hiring|employab|portfolio/i,
      skill: 'show in a résumé or interview how past experience fits a job',
    },
    {
      key: 'budgeting',
      name: 'Budgeting',
      match: /budget|financ|money|\bcost|income|saving|spending/i,
      skill: 'make a simple budget and explain each spending choice',
    },
    {
      key: 'postSecondary',
      name: 'Post-Secondary Options',
      match: /post-?secondary|graduat|transition|pathway|apprentice|college|universit|training|scholarship/i,
      skill: 'compare two options for after graduation by cost, time and entry requirements',
    },
  ],
  // Second languages (lane H, Nov 1): French, Spanish, Punjabi, Japanese
  // and the rest share one table, ASL too: the skills say "the
  // language", never which one, hold for a signed language and for one
  // without verb endings, articles or a shared script, and assume
  // nothing about which languages the family speaks. Listening sits
  // before reading so "Listening Comprehension" is listening;
  // communicating before understanding so "Thinking and Communicating"
  // is communicating.
  languages: [
    {
      key: 'listening',
      name: 'Listening',
      match: /listen|audio|speech|\bsign(ing|ed)\b|viewing|comprehen/i,
      skill: 'find the main idea in a short spoken or signed message',
    },
    {
      key: 'speaking',
      name: 'Speaking',
      match: /speak|\boral|conversation|pronunc|dialogue|presentation|presenting/i,
      skill: 'ask and answer simple questions in the language in a short conversation',
    },
    {
      key: 'reading',
      name: 'Reading',
      match: /\bread|written text|\bprint/i,
      skill: 'say what a short text in the language is about',
    },
    {
      key: 'writing',
      name: 'Writing',
      match: /writ|compos|paragraph|sentence/i,
      skill: 'write a short paragraph in the language in the right word order',
    },
    {
      key: 'vocabulary',
      name: 'Vocabulary',
      match: /vocab|\bwords?\b|lexic/i,
      skill: 'use the new words from each unit in full sentences',
    },
    {
      key: 'grammar',
      name: 'Grammar',
      match: /grammar|\bverb|tense|structure|accura|conjugat|agreement/i,
      skill: 'use the verb form or marker for who is acting and when',
    },
    {
      key: 'culture',
      name: 'Culture',
      match: /cultur|communit|tradition|awareness|identity|perspective|\bsocial/i,
      skill: 'describe a custom of a community that uses the language',
    },
    {
      key: 'communicating',
      name: 'Communicating',
      match: /communicat|interact|exchange|express|respond|engag/i,
      skill: 'use another word or a gesture to be understood in the language',
    },
    {
      key: 'understanding',
      name: 'Understanding',
      match: /understand|meaning|interpret|gist|negotiat|think/i,
      skill: 'use the words around an unknown word to guess its meaning',
    },
  ],
};
