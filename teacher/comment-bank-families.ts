import { getLearningMap } from '../shared/data-learning-map.ts';
import { COURSES } from '../shared/data.ts';
import { commentSource } from '../shared/comment-source.ts';

/* The kind of class, for the bank's subject wording: one of adst, arts,
   career, ela, languages, math, pe, science, socials, or '' when
   unknown. From the learning map's subject (its BC subject area, or its
   course tag), else the class's name. Languages (lane H, Nov 1) are the
   second-language courses: French, Spanish, Punjabi, Japanese, Mandarin,
   Korean, German, Italian, ASL and the like. */
var FAMILIES: Record<string, string> = {
  'Applied Design, Skills and Technologies': 'adst',
  'Arts Education': 'arts',
  'Career Education': 'career',
  'English Language Arts': 'ela',
  'Français langue seconde - immersion': 'ela',
  Languages: 'languages',
  'Second Languages': 'languages',
  Mathematics: 'math',
  'Physical and Health Education': 'pe',
  Science: 'science',
  'Social Studies': 'socials',
};
var TAG_FAMILIES: [RegExp, string][] = [
  [/^(PHE|AL|FC|ODED)\d/, 'pe'],
  [/^(SCI|ANAT|BIO|CHEM|EARTH|ENVSCI|GEO|LS\d+SCI|PHYS|SFC)/, 'science'],
  [/^(MATH|APPM|CALC|CS\d|FOM|FPC|HOM|PC\d|STAT|WPM)/, 'math'],
  // Second languages. French Immersion (FRAL) is language arts taught in French and falls to ela.
  [/^(FR|SPAN|SPN|PUNJ|PUN|JAPN|JPN|MAND|MAN|KOR|KORN|GERM|GER|ITAL|ITL|ASL|HIND|ARAB)\d/, 'languages'],
  [/^(ELA|COMP\d|CW|EFP|ES12|FRAL|LS\d|NM|NMED|SL|SPKN|HUM)/, 'ela'],
  [/^(SS|ASIA|BCFP|CC12|CIS12|ECON|ESS|GEN|HGEO|HIST|INDS|LAW|PGEO|PHIL|PHYG|POL|REL|SJ|URB)/, 'socials'],
  [/^(CAREE|CLC|CLE)/, 'career'],
  [
    /^(ARTS|ARTSTUDIO|CHOR|CMUSIC|COMP_PROD|CP12|DANCE|DCHORE|DCOMP|DCOND|DFOUND|DRAMA|DSD|DTEP|FTVT|GARTS|INS|MEDIA|MTHEATRE|MUSIC|PHOTO|SA2D|SA3D|THCO|THPROD|VA)/,
    'arts',
  ],
];
var NAME_FAMILIES: [RegExp, string][] = [
  [/\b(pe|p\.e\.|phys(ical)?\s*(and health )?ed|fitness|outdoor|active living|health)\b/i, 'pe'],
  [/\b(science|biology|chemistry|physics|earth|geology|environmental)\b/i, 'science'],
  [/\b(math|calculus|pre-?calc|statistics|foundations|workplace math)/i, 'math'],
  [/\b(english|ela|literary|composition|creative writing|spoken language|new media|humanities)\b/i, 'ela'],
  [/\b(social|socials|history|geography|law|philosophy|economics|political|psychology|genocide|justice)\b/i, 'socials'],
  [/\b(career|planning|clc|cle)\b/i, 'career'],
  // After socials and ela, so "Social Studies 9 French Immersion" stays
  // socials; "immersion" alone names no kind of class.
  [
    /\b(french|français|francais|spanish|punjabi|japanese|mandarin|korean|german|italian|hindi|arabic|asl|sign language)\b/i,
    'languages',
  ],
  [/\b(drama|theatre|theater|music|band|choir|choral|dance|art|arts|photo|film|media arts|visual)\b/i, 'arts'],
  [
    /\b(foods|textiles|wood|metal|tech|computer|coding|design|engineering|business|marketing|automotive|electronics|drafting|culinary|robotics|adst|shop)\b/i,
    'adst',
  ],
];
function familyOf(cid: string) {
  const from = commentSource();
  if (from) return familyIn(from.course(cid).subject, from.course(cid).name);
  var map = getLearningMap(cid);
  var sub = map && map.subjects && map.subjects[0];
  if (sub && sub.family && FAMILIES[sub.family]) return FAMILIES[sub.family];
  return familyIn((sub && String(sub.id || '')) || '', (COURSES[cid] && COURSES[cid].name) || '');
}
function familyIn(tag: string, name: string): string {
  for (var i = 0; tag && i < TAG_FAMILIES.length; i++)
    if ((TAG_FAMILIES[i][0] as RegExp).test(tag)) return TAG_FAMILIES[i][1];
  for (var k = 0; name && k < NAME_FAMILIES.length; k++)
    if ((NAME_FAMILIES[k][0] as RegExp).test(name)) return NAME_FAMILIES[k][1];
  return '';
}

export const CommentBankFamilies = { familyOf };
