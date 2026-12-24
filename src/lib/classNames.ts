// What a class is called when there's no room for its name (a phone's week), and the ways people
// say it when they type homework in a hurry ('math', 'cs', 'gov').

/** subject -> the words that mean it; the first match wins, so specific subjects come first */
const SUBJECTS: { short: string; match: RegExp; says: string[] }[] = [
  { short: 'CS', match: /comp(uter|\.)?\s*sci|computer|coding|programming|\bcsa?\b/i, says: ['cs', 'comp sci', 'compsci', 'computer science', 'coding'] },
  { short: 'Bio', match: /biolog|\bbio\b/i, says: ['bio', 'biology', 'science'] },
  { short: 'Chem', match: /chem/i, says: ['chem', 'chemistry', 'science'] },
  { short: 'Phys', match: /physics/i, says: ['physics', 'phys', 'science'] },
  { short: 'PE', match: /\bpe\b|p\.e\.|phys(ical)?\.? ed|\bgym\b/i, says: ['pe', 'gym', 'health'] },
  { short: 'Stats', match: /statist|\bstats\b/i, says: ['stats', 'statistics', 'math'] },
  { short: 'Pre-calc', match: /pre-?\s?calc/i, says: ['precalc', 'pre-calc', 'calc', 'math'] },
  { short: 'Calc', match: /calc/i, says: ['calc', 'calculus', 'math'] },
  { short: 'Alg', match: /algebra/i, says: ['algebra', 'alg', 'math'] },
  { short: 'Geo', match: /geometr/i, says: ['geometry', 'geo', 'math'] },
  { short: 'Math', match: /math/i, says: ['math', 'maths'] },
  { short: 'Hist', match: /histor|\bapush\b/i, says: ['history', 'hist', 'social studies'] },
  { short: 'Soc', match: /social stud/i, says: ['social studies', 'history'] },
  { short: 'Gov', match: /government|politic|civics|\bgov\b/i, says: ['gov', 'government', 'civics'] },
  { short: 'Econ', match: /econ/i, says: ['econ', 'economics'] },
  { short: 'Psych', match: /psych/i, says: ['psych', 'psychology'] },
  { short: 'ELA', match: /language arts|\bela\b/i, says: ['ela', 'english', 'language arts'] },
  { short: 'Eng', match: /english/i, says: ['english', 'eng'] },
  { short: 'Lit', match: /literature|\blit\b/i, says: ['lit', 'literature', 'english'] },
  { short: 'Span', match: /spanish/i, says: ['spanish', 'span'] },
  { short: 'French', match: /french/i, says: ['french'] },
  { short: 'Env', match: /enviro/i, says: ['enviro', 'environmental', 'science', 'apes'] },
  { short: 'Orch', match: /orchestra/i, says: ['orchestra', 'orch'] },
  { short: 'Art', match: /\barts?\b/i, says: ['art'] },
  { short: 'Health', match: /health/i, says: ['health'] },
  { short: 'Sci', match: /scien/i, says: ['science', 'sci'] },
];

/** words that say which level, not which class */
const LEVEL = /^(ap|honors?|hon|h|cp|accelerated|acc|advanced|adv|intro(duction)?|to|the|of|us|world|i{1,3}|iv|v|\d+)$/i;

const words = (s: string) => s.split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** 'AP Biology' -> 'Bio', 'Marine Ecology' -> 'Marine' */
export function shortClassName(name: string): string {
  const s = SUBJECTS.find((x) => x.match.test(name));
  if (s) return s.short;
  const all = words(name);
  return all.find((w) => !LEVEL.test(w)) ?? all[0] ?? name;
}

/** lowercase ways to say this class, longest first: its name, its main words and its subject */
export function classAliases(name: string): string[] {
  const n = name.trim().toLowerCase();
  const own = words(n).filter((w) => w.length > 2 && !LEVEL.test(w));
  const subject = SUBJECTS.find((x) => x.match.test(name));
  return [...new Set([n, ...own, ...(subject?.says ?? [])])].filter(Boolean).sort((a, b) => b.length - a.length);
}
