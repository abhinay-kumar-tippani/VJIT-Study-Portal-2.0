import {
  ALL_SUBJECTS,
  RESOURCE_CATEGORIES,
  SUBJECT_ALIASES,
  SUBJECT_TYPE_SHORT,
  classifySubject,
  getSemesterMeta,
  type ResourceCategorySlug,
  type SubjectGroupType,
} from './subjects';
import type { ExamType } from './resourceMeta';

export interface CatalogSearchEntry {
  key: string;
  id: string;
  label: string;
  short: string;
  branch: string;
  semester: number;
  semesterCode: string;
  semesterLabel: string;
  type: SubjectGroupType;
  typeLabel: string;
  aliases: string[];
  href: string;
}

export interface ParsedQuery {
  raw: string;
  normalized: string;
  category: ResourceCategorySlug | null;
  categoryLabel: string | null;
  examType: ExamType | null;
  semester: number | null;
  unit: number | null;
  year: number | null;
  month: string | null;
  wantsLab: boolean;
  subjectTerms: string[];
}

export interface SearchSuggestion {
  key: string;
  kind: 'smart' | 'subject' | 'file';
  title: string;
  subtitle: string;
  shortCode: string;
  branch: string;
  semester: number;
  typeLabel: string;
  href: string;
  score: number;
  category?: ResourceCategorySlug;
  isPinned?: boolean;
  isRecent?: boolean;
}

const MONTH_TOKENS: Record<string, string> = {
  jan: 'Jan', january: 'Jan',
  feb: 'Feb', february: 'Feb',
  mar: 'Mar', march: 'Mar',
  apr: 'Apr', april: 'Apr',
  may: 'May',
  jun: 'Jun', june: 'Jun',
  jul: 'July', july: 'July',
  aug: 'Aug', august: 'Aug',
  sep: 'Sep', sept: 'Sep', september: 'Sep',
  oct: 'Oct', october: 'Oct',
  nov: 'Nov', november: 'Nov',
  dec: 'Dec', december: 'Dec',
};

const STOP_WORDS = new Set([
  'the', 'for', 'of', 'in', 'to', 'a', 'an', 'my', 'me', 'get', 'find', 'show', 'give', 'and', 'all', 'with',
]);

let cachedCatalog: CatalogSearchEntry[] | null = null;

export function buildSubjectCatalog(): CatalogSearchEntry[] {
  if (cachedCatalog) return cachedCatalog;
  const entries: CatalogSearchEntry[] = [];

  for (const [semStr, branchMap] of Object.entries(ALL_SUBJECTS)) {
    const sem = Number(semStr);
    const meta = getSemesterMeta(sem);
    for (const [branch, config] of Object.entries(branchMap)) {
      const addList = (list: typeof config.theory, isLabList: boolean) => {
        for (const s of list) {
          const type = classifySubject(s, isLabList);
          const aliases = Array.from(
            new Set([
              ...(SUBJECT_ALIASES[s.id] ?? []),
              s.id.toLowerCase(),
              s.short.toLowerCase(),
              s.label.toLowerCase(),
            ])
          );
          entries.push({
            key: `${branch}:${sem}:${s.id}`,
            id: s.id,
            label: s.label,
            short: s.short,
            branch,
            semester: sem,
            semesterCode: meta.code,
            semesterLabel: meta.shortLabel,
            type,
            typeLabel: SUBJECT_TYPE_SHORT[type],
            aliases,
            href: `/subject/${encodeURIComponent(s.id)}?branch=${encodeURIComponent(branch)}&semester=${sem}`,
          });
        }
      };

      addList(config.theory, false);
      addList(config.lab ?? [], true);
    }
  }

  cachedCatalog = entries;
  return entries;
}

/**
 * Deterministic, zero-AI student query parser.
 * Understands abbreviations, typos, exam types, units, semesters, months, and years.
 */
export function parseSearchQuery(raw: string): ParsedQuery {
  const normalized = raw.toLowerCase().replace(/[,/]+/g, ' ').replace(/\s+/g, ' ').trim();
  let working = ` ${normalized} `;

  let category: ResourceCategorySlug | null = null;
  let examType: ExamType | null = null;
  let semester: number | null = null;
  let unit: number | null = null;
  let year: number | null = null;
  let month: string | null = null;
  let wantsLab = false;

  const consume = (pattern: RegExp) => {
    working = working.replace(pattern, ' ');
  };

  // Semester patterns: "1-1" .. "4-2", "sem 4", "semester 4", "ii-ii", "3rd sem"
  const semCodeMap: Record<string, number> = {
    '1-1': 1, '1-2': 2, '2-1': 3, '2-2': 4,
    '3-1': 5, '3-2': 6, '4-1': 7, '4-2': 8,
    'i-i': 1, 'i-ii': 2, 'ii-i': 3, 'ii-ii': 4,
    'iii-i': 5, 'iii-ii': 6, 'iv-i': 7, 'iv-ii': 8,
  };
  const codeMatch = working.match(/\b(1-1|1-2|2-1|2-2|3-1|3-2|4-1|4-2|i-i|i-ii|ii-i|ii-ii|iii-i|iii-ii|iv-i|iv-ii)\b/);
  if (codeMatch) {
    semester = semCodeMap[codeMatch[1]] ?? null;
    consume(new RegExp(`\\b${codeMatch[1]}\\b`, 'g'));
  }

  const semNumMatch = working.match(/\b(?:sem(?:ester)?)\s*([1-8])\b/) || working.match(/\b([1-8])(?:st|nd|rd|th)?\s*sem(?:ester)?\b/);
  if (semNumMatch && !semester) {
    semester = Number(semNumMatch[1]);
    consume(/\b(?:sem(?:ester)?)\s*[1-8]\b/g);
    consume(/\b[1-8](?:st|nd|rd|th)?\s*sem(?:ester)?\b/g);
  }

  // Unit patterns: "unit 2", "unit-2", "u2"
  const unitMatch = working.match(/\bunit[\s\-]*([1-5])\b/) || working.match(/\bu([1-5])\b/);
  if (unitMatch) {
    unit = Number(unitMatch[1]);
    consume(/\bunit[\s\-]*[1-5]\b/g);
    consume(/\bu[1-5]\b/g);
  }

  // Year patterns: 2020..2027
  const yearMatch = working.match(/\b(202[0-7])\b/);
  if (yearMatch) {
    year = Number(yearMatch[1]);
    consume(/\b202[0-7]\b/g);
  }

  // Month tokens
  for (const [token, canonical] of Object.entries(MONTH_TOKENS)) {
    const re = new RegExp(`\\b${token}\\b`);
    if (re.test(working)) {
      month = canonical;
      consume(new RegExp(`\\b${token}\\b`, 'g'));
      break;
    }
  }

  // Exam types & typos
  if (/\b(supply|suply|supl|supple|supplementary|supplimentary|backlog)\b/.test(working)) {
    examType = 'supply';
    category = category ?? 'pyq';
    consume(/\b(supply|suply|supl|supple|supplementary|supplimentary|backlog)\b/g);
  } else if (/\b(regular|reg)\b/.test(working)) {
    examType = 'regular';
    category = category ?? 'pyq';
    consume(/\b(regular|reg)\b/g);
  } else if (/\bmid[\s\-]*(1|i)\b/.test(working)) {
    examType = 'mid1';
    consume(/\bmid[\s\-]*(1|i)\b/g);
  } else if (/\bmid[\s\-]*(2|ii)\b/.test(working)) {
    examType = 'mid2';
    consume(/\bmid[\s\-]*(2|ii)\b/g);
  }

  // Lab keywords
  if (/\b(lab|labs|laboratory|record|manual|experiment|practical)\b/.test(working)) {
    wantsLab = true;
    consume(/\b(record|manual|experiment|practical)\b/g);
    // Keep 'lab' stripped from pure subject matching so "Java lab record" matches OOPs-Java-Lab
    consume(/\b(lab|labs|laboratory)\b/g);
  }

  // Resource categories & common phrases
  if (/\b(pyq|pyqs|past\s+papers?|previous\s+papers?|previous\s+questions?|question\s+papers?|old\s+papers?|papers?)\b/.test(working)) {
    category = 'pyq';
    consume(/\b(pyq|pyqs|past\s+papers?|previous\s+papers?|previous\s+questions?|question\s+papers?|old\s+papers?|papers?)\b/g);
  } else if (/\b(question\s+banks?|q[\s\-]*banks?|qb|important\s+questions?|imp\s+questions?|important|imp)\b/.test(working)) {
    category = 'qbank';
    consume(/\b(question\s+banks?|q[\s\-]*banks?|qb|important\s+questions?|imp\s+questions?|important|imp)\b/g);
  } else if (/\b(syllabus|syllabi|curriculum|portions?)\b/.test(working)) {
    category = 'syllabus';
    consume(/\b(syllabus|syllabi|curriculum|portions?)\b/g);
  } else if (/\b(textbooks?|text\s+books?|books?|reference\s+books?|tb)\b/.test(working)) {
    category = 'textbook';
    consume(/\b(textbooks?|text\s+books?|books?|reference\s+books?|tb)\b/g);
  } else if (/\b(youtube|yt|videos?|playlists?|lectures?)\b/.test(working)) {
    category = 'youtube';
    consume(/\b(youtube|yt|videos?|playlists?|lectures?)\b/g);
  } else if (/\b(notes?|handwritten|slides?|ppts?|material|materials|pdfs?)\b/.test(working)) {
    category = 'notes';
    consume(/\b(notes?|handwritten|slides?|ppts?|material|materials|pdfs?)\b/g);
  }

  // If user asked for a specific unit without naming a category, default smart jump to Notes
  if (unit !== null && !category) {
    category = 'notes';
  }

  const subjectTerms = working
    .replace(/[^a-z0-9\s\-]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0 && !STOP_WORDS.has(t));

  const categoryLabel = category
    ? RESOURCE_CATEGORIES.find((c) => c.slug === category)?.label ?? category
    : null;

  return {
    raw,
    normalized,
    category,
    categoryLabel,
    examType,
    semester,
    unit,
    year,
    month,
    wantsLab,
    subjectTerms,
  };
}

/** Tiny Levenshtein distance for forgiving typo tolerance on short tokens */
function editDistance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 99;
  const dp: number[][] = Array.from({ length: a.length + 1 }, () => []);
  for (let i = 0; i <= a.length; i++) dp[i][0] = i;
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
  }
  return dp[a.length][b.length];
}

export interface SearchPersonalization {
  homeBranch?: string;
  homeSemester?: number;
  pinnedKeys?: string[]; // `${branch}:${semester}:${subjectId}`
  recentKeys?: string[];
}

export function buildDeepLink(
  entry: CatalogSearchEntry,
  parsed: ParsedQuery
): string {
  const params = new URLSearchParams({
    branch: entry.branch,
    semester: String(entry.semester),
  });
  if (parsed.category) params.set('tab', parsed.category);
  if (parsed.unit !== null) params.set('unit', String(parsed.unit));
  if (parsed.examType && parsed.examType !== 'unknown') params.set('examType', parsed.examType);
  if (parsed.year !== null) params.set('year', String(parsed.year));
  if (parsed.month) params.set('month', parsed.month);
  return `/subject/${encodeURIComponent(entry.id)}?${params.toString()}`;
}

function scoreEntry(
  entry: CatalogSearchEntry,
  parsed: ParsedQuery,
  prefs?: SearchPersonalization
): number {
  let score = 0;
  const subjectText = parsed.subjectTerms.join(' ').trim();
  const shortLower = entry.short.toLowerCase();
  const idLower = entry.id.toLowerCase();
  const labelLower = entry.label.toLowerCase();

  // Semester filter boost / match
  if (parsed.semester !== null) {
    if (entry.semester === parsed.semester) score += 28;
    else return 0; // Respect explicit semester query like "2-2 DBMS"
  }

  // Lab preference
  if (parsed.wantsLab) {
    if (entry.type === 'lab') score += 35;
    else score -= 18;
  }

  if (subjectText.length > 0) {
    let matched = false;

    // 1. Exact ID / short / alias match (handles "DM" -> BOTH DM and OE-DM!)
    if (shortLower === subjectText || idLower === subjectText || entry.aliases.includes(subjectText)) {
      score += 120;
      matched = true;
    } else if (labelLower.includes(subjectText)) {
      score += 90;
      matched = true;
    } else {
      // Check each token against aliases / label words
      let tokenHits = 0;
      for (const term of parsed.subjectTerms) {
        if (
          shortLower === term ||
          idLower === term ||
          entry.aliases.some((al) => al === term || al.split(/\s+/).includes(term))
        ) {
          score += 55;
          tokenHits++;
        } else if (labelLower.includes(term) || idLower.includes(term)) {
          score += 32;
          tokenHits++;
        } else if (
          term.length >= 4 &&
          entry.aliases.some((al) => al.length >= 4 && editDistance(al, term) <= 1)
        ) {
          score += 24;
          tokenHits++;
        }
      }
      if (tokenHits > 0 && tokenHits >= Math.min(parsed.subjectTerms.length, 2)) {
        matched = true;
      } else if (tokenHits === parsed.subjectTerms.length) {
        matched = true;
      }
    }

    if (!matched) return 0;
  } else if (parsed.semester !== null || parsed.wantsLab || parsed.category !== null) {
    // Allow queries like "2-2", "labs", or "PYQs" with no subject term
    score += 20;
  } else {
    return 0;
  }

  // Personalization tie-breakers (subtle enough that ambiguous matches like DM always stay visible!)
  if (prefs?.pinnedKeys?.includes(entry.key)) score += 16;
  if (prefs?.recentKeys?.includes(entry.key)) score += 10;
  if (prefs?.homeBranch && entry.branch === prefs.homeBranch) score += 14;
  if (prefs?.homeSemester && entry.semester === prefs.homeSemester) score += 8;

  // Prefer core theory slightly over labs when user didn't ask for a lab
  if (!parsed.wantsLab && entry.type === 'lab' && subjectText) {
    score -= 10;
  }

  return score;
}

export function searchCatalog(
  query: string,
  prefs?: SearchPersonalization
): {
  parsed: ParsedQuery;
  smartActions: SearchSuggestion[];
  subjects: SearchSuggestion[];
} {
  const catalog = buildSubjectCatalog();
  const parsed = parseSearchQuery(query);

  if (!query.trim()) {
    // Empty query: pinned first, then recent, then home branch & semester
    const ranked = catalog
      .map((entry) => {
        const isPinned = prefs?.pinnedKeys?.includes(entry.key) ?? false;
        const isRecent = prefs?.recentKeys?.includes(entry.key) ?? false;
        let score = 0;
        if (isPinned) score += 100;
        if (isRecent) score += 60;
        if (prefs?.homeBranch && entry.branch === prefs.homeBranch) score += 30;
        if (prefs?.homeSemester && entry.semester === prefs.homeSemester) score += 20;
        if (entry.type === 'theory') score += 5;
        return { entry, score, isPinned, isRecent };
      })
      .sort((a, b) => b.score - a.score || b.entry.semester - a.entry.semester)
      .slice(0, 12);

    return {
      parsed,
      smartActions: [],
      subjects: ranked.map(({ entry, score, isPinned, isRecent }) => ({
        key: entry.key,
        kind: 'subject',
        title: entry.label,
        subtitle: `${entry.branch} · ${entry.semesterLabel} · ${entry.typeLabel}`,
        shortCode: entry.short,
        branch: entry.branch,
        semester: entry.semester,
        typeLabel: entry.typeLabel,
        href: entry.href,
        score,
        isPinned,
        isRecent,
      })),
    };
  }

  const scored = catalog
    .map((entry) => ({
      entry,
      score: scoreEntry(entry, parsed, prefs),
      isPinned: prefs?.pinnedKeys?.includes(entry.key) ?? false,
      isRecent: prefs?.recentKeys?.includes(entry.key) ?? false,
    }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || b.entry.semester - a.entry.semester);

  const hasIntent = Boolean(
    parsed.category || parsed.examType || parsed.unit !== null || parsed.year !== null || parsed.month
  );

  // Deduplicate smart jump by subject+semester+branch so shared subjects stay crisp
  const smartActions: SearchSuggestion[] = [];
  if (hasIntent) {
    const intentParts: string[] = [];
    if (parsed.categoryLabel) intentParts.push(parsed.categoryLabel);
    if (parsed.unit !== null) intentParts.push(`Unit ${parsed.unit}`);
    if (parsed.examType === 'supply') intentParts.push('Supplementary');
    if (parsed.examType === 'regular') intentParts.push('Regular');
    if (parsed.month && parsed.year) intentParts.push(`${parsed.month} ${parsed.year}`);
    else if (parsed.month) intentParts.push(parsed.month);
    else if (parsed.year) intentParts.push(String(parsed.year));

    const intentLabel = intentParts.join(' · ');

    for (const item of scored.slice(0, 4)) {
      smartActions.push({
        key: `smart:${item.entry.key}:${intentLabel}`,
        kind: 'smart',
        title: `${item.entry.label} — ${intentLabel}`,
        subtitle: `${item.entry.branch} · ${item.entry.semesterLabel} · ${item.entry.typeLabel}`,
        shortCode: item.entry.short,
        branch: item.entry.branch,
        semester: item.entry.semester,
        typeLabel: item.entry.typeLabel,
        href: buildDeepLink(item.entry, parsed),
        score: item.score + 50,
        category: parsed.category ?? undefined,
        isPinned: item.isPinned,
        isRecent: item.isRecent,
      });
    }
  }

  const subjects: SearchSuggestion[] = scored.slice(0, 16).map(({ entry, score, isPinned, isRecent }) => ({
    key: entry.key,
    kind: 'subject',
    title: entry.label,
    subtitle: `${entry.branch} · ${entry.semesterLabel} · ${entry.typeLabel}`,
    shortCode: entry.short,
    branch: entry.branch,
    semester: entry.semester,
    typeLabel: entry.typeLabel,
    href: hasIntent ? buildDeepLink(entry, parsed) : entry.href,
    score,
    category: parsed.category ?? undefined,
    isPinned,
    isRecent,
  }));

  return { parsed, smartActions, subjects };
}

export function buildEmptySearchSuggestions(
  query: string,
  parsed: ParsedQuery,
  homeBranch = 'CSE-AIML',
  homeSemester = 5
): Array<{ label: string; action: 'search' | 'navigate'; value: string }> {
  const suggestions: Array<{ label: string; action: 'search' | 'navigate'; value: string }> = [];

  if (parsed.subjectTerms.length > 0 && (parsed.category || parsed.examType || parsed.unit || parsed.semester)) {
    const justSubject = parsed.subjectTerms.join(' ').toUpperCase();
    suggestions.push({
      label: `Search just "${justSubject}"`,
      action: 'search',
      value: justSubject,
    });
  }

  suggestions.push({
    label: `Browse ${homeBranch} · Sem 4 (2-2)`,
    action: 'navigate',
    value: `/branch/${encodeURIComponent(homeBranch)}/semester/4`,
  });

  suggestions.push({
    label: `Browse ${homeBranch} · Sem ${homeSemester}`,
    action: 'navigate',
    value: `/branch/${encodeURIComponent(homeBranch)}/semester/${homeSemester}`,
  });

  if (query.trim()) {
    const reqParams = new URLSearchParams({
      branch: homeBranch,
      semester: String(parsed.semester ?? homeSemester),
    });
    suggestions.push({
      label: 'Request missing material',
      action: 'navigate',
      value: `/contribute?${reqParams.toString()}`,
    });
  }

  return suggestions;
}
