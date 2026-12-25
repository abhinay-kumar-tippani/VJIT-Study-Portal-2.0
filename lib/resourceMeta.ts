export type ExamType = 'regular' | 'supply' | 'mid1' | 'mid2' | 'unknown';

export interface ResourceMetadataOverride {
  title?: string;
  unit?: number | null;
  examType?: ExamType;
  examMonth?: string;
  examYear?: number | null;
  regulation?: string;
}

export interface ParsedResourceMeta {
  rawName: string;
  /** Primary readable heading (e.g., "July 2024" or "Unit 3 · Normalization") */
  primaryTitle: string;
  /** Secondary concise qualifier (e.g., "Supplementary", "Regular", "Handwritten") */
  qualifier: string;
  /** Full combined title for desktop/search (e.g., "July 2024 · Supplementary") */
  displayTitle: string;
  unit: number | null;
  part: number | null;
  topic: string | null;
  examType: ExamType;
  examSession: string | null;
  examYear: number | null;
  regulation: string | null;
  fileFormat: 'PDF' | 'Image' | 'DOCX' | 'Video' | 'File';
  needsReview: boolean;
}

const MONTH_MAP: Record<string, string> = {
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

const MONTH_ORDER: Record<string, number> = {
  Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6,
  July: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12,
};

export function stripExtension(name: string): string {
  return name.replace(/\.[a-zA-Z0-9]{2,5}$/, '').trim();
}

export function detectFileFormat(
  mimeTypeOrFileType?: string,
  fileName?: string
): 'PDF' | 'Image' | 'DOCX' | 'Video' | 'File' {
  const m = (mimeTypeOrFileType ?? '').toLowerCase();
  const f = (fileName ?? '').toLowerCase();
  if (m.includes('pdf') || f.endsWith('.pdf')) return 'PDF';
  if (m.includes('image') || /\.(jpe?g|png|webp|gif)$/.test(f)) return 'Image';
  if (m.includes('word') || m.includes('document') || m === 'docx' || /\.(docx?|rtf)$/.test(f)) return 'DOCX';
  if (m.includes('youtube') || m === 'video') return 'Video';
  return 'File';
}

export function getViewActionLabel(fileFormat: ParsedResourceMeta['fileFormat']): string {
  switch (fileFormat) {
    case 'PDF': return 'View PDF';
    case 'Image': return 'View image';
    case 'DOCX': return 'Open doc';
    case 'Video': return 'Watch video';
    default: return 'Open file';
  }
}

export function formatFileSize(bytes?: string | number | null): string {
  if (bytes === undefined || bytes === null || bytes === '') return '';
  const n = Number(bytes);
  if (!Number.isFinite(n) || n <= 0) return '';
  if (n >= 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  if (n >= 1024) return `${Math.round(n / 1024)} KB`;
  return `${n} B`;
}

export function isLargeFile(bytes?: string | number | null): boolean {
  const n = Number(bytes);
  return Number.isFinite(n) && n >= 20 * 1024 * 1024;
}

export function formatExamTypeLabel(examType: ExamType): string {
  switch (examType) {
    case 'supply': return 'Supplementary';
    case 'regular': return 'Regular';
    case 'mid1': return 'Mid 1';
    case 'mid2': return 'Mid 2';
    default: return '';
  }
}

function normalizeYear(raw: string): number | null {
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  if (raw.length === 4 && n >= 2015 && n <= 2035) return n;
  if (raw.length === 2 && n >= 15 && n <= 35) return 2000 + n;
  return null;
}

function parseExamSession(cleaned: string): {
  examSession: string | null;
  examYear: number | null;
  monthRank: number;
} {
  // e.g. "DEC-JAN 22-23" or "DEC/JAN 2022-23"
  const dualMonthDualYear = cleaned.match(
    /\b(jan|feb|mar|apr|may|jun|july?|aug|sept?|oct|nov|dec)[a-z]*[\s_\-\/]+(jan|feb|mar|apr|may|jun|july?|aug|sept?|oct|nov|dec)[a-z]*[\s_\-\/]+(20\d{2}|\d{2})[\s_\-\/](20\d{2}|\d{2})\b/i
  );
  if (dualMonthDualYear) {
    const m1 = MONTH_MAP[dualMonthDualYear[1].toLowerCase()] ?? dualMonthDualYear[1];
    const m2 = MONTH_MAP[dualMonthDualYear[2].toLowerCase()] ?? dualMonthDualYear[2];
    const y1 = normalizeYear(dualMonthDualYear[3]);
    const y2Short = dualMonthDualYear[4].slice(-2);
    if (y1) {
      return {
        examSession: `${m1}–${m2} ${y1}–${y2Short}`,
        examYear: y1 + 1,
        monthRank: MONTH_ORDER[m2] ?? 1,
      };
    }
  }

  // e.g. "JAN-FEB-2024" or "DEC_JAN_25"
  const dualMonthSingleYear = cleaned.match(
    /\b(jan|feb|mar|apr|may|jun|july?|aug|sept?|oct|nov|dec)[a-z]*[\s_\-\/]+(jan|feb|mar|apr|may|jun|july?|aug|sept?|oct|nov|dec)[a-z]*[\s_\-\/]+(20\d{2}|\d{2})\b/i
  );
  if (dualMonthSingleYear) {
    const m1 = MONTH_MAP[dualMonthSingleYear[1].toLowerCase()] ?? dualMonthSingleYear[1];
    const m2 = MONTH_MAP[dualMonthSingleYear[2].toLowerCase()] ?? dualMonthSingleYear[2];
    const y = normalizeYear(dualMonthSingleYear[3]);
    if (y) {
      return {
        examSession: `${m1}–${m2} ${y}`,
        examYear: y,
        monthRank: MONTH_ORDER[m2] ?? 1,
      };
    }
  }

  // e.g. "JULY 2024", "DEC-2023", "OCT_24", "FEB 2023"
  const singleMonth = cleaned.match(
    /\b(jan|feb|mar|apr|may|jun|july?|aug|sept?|oct|nov|dec)[a-z]*[\s_\-\/]+(20\d{2}|\d{2})\b/i
  );
  if (singleMonth) {
    const m = MONTH_MAP[singleMonth[1].toLowerCase()] ?? singleMonth[1];
    const y = normalizeYear(singleMonth[2]);
    if (y) {
      return {
        examSession: `${m} ${y}`,
        examYear: y,
        monthRank: MONTH_ORDER[m] ?? 1,
      };
    }
  }

  // Standalone 4-digit year only (no invented month!)
  const yearOnly = cleaned.match(/\b(20[123]\d)\b/);
  if (yearOnly) {
    const y = Number(yearOnly[1]);
    return {
      examSession: `${y}`,
      examYear: y,
      monthRank: 0,
    };
  }

  return { examSession: null, examYear: null, monthRank: 0 };
}

function parseExamType(cleaned: string): ExamType {
  const lower = cleaned.toLowerCase();
  if (/\b(supply|suply|suppl|supple|supplementary)\b/.test(lower)) return 'supply';
  if (/\b(regular|reg)\b/.test(lower)) return 'regular';
  if (/\bmid[\s_\-]*(1|i)\b/.test(lower)) return 'mid1';
  if (/\bmid[\s_\-]*(2|ii)\b/.test(lower)) return 'mid2';
  return 'unknown';
}

function parseRegulation(cleaned: string): string | null {
  const m = cleaned.match(/\b(R\d{2})\b/i);
  return m ? m[1].toUpperCase() : null;
}

function parseUnitAndPart(cleaned: string): {
  unit: number | null;
  part: number | null;
  topic: string | null;
} {
  // Ignore ranges like "I to V-UNITS" or "Units 1-5"
  if (/\b(i\s*to\s*v|1\s*(to|-)\s*5|all\s*units)\b/i.test(cleaned)) {
    return { unit: null, part: null, topic: 'All units (I–V)' };
  }

  const unitMatch = cleaned.match(/\bunit[\s_\-]*([1-5]|i{1,3}|iv|v)\b/i);
  let unit: number | null = null;
  if (unitMatch) {
    const raw = unitMatch[1].toLowerCase();
    const roman: Record<string, number> = { i: 1, ii: 2, iii: 3, iv: 4, v: 5 };
    unit = roman[raw] ?? Number(raw);
    if (!Number.isFinite(unit)) unit = null;
  }

  const partMatch = cleaned.match(/\bpart[\s_\-]*(\d+)\b/i);
  const part = partMatch ? Number(partMatch[1]) : null;

  // Extract meaningful parenthetical or trailing descriptor
  let topic: string | null = null;
  const parenMatch = cleaned.match(/\(([^)]+)\)/);
  if (parenMatch) {
    const inside = parenMatch[1].trim();
    if (!/^part[\s_\-]*\d+$/i.test(inside) && !/^unit[\s_\-]*\d+$/i.test(inside)) {
      topic = inside
        .replace(/-/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    }
  } else if (unit !== null) {
    // Trailing descriptor like "DBMS-Unit-3 - Problems" or "DM Unit 4 notes"
    const afterUnit = cleaned
      .replace(/.*?\bunit[\s_\-]*([1-5]|i{1,3}|iv|v)\b/i, '')
      .replace(/^[\s_\-–—:]+/, '')
      .replace(/\b(part[\s_\-]*\d+|notes?|pdf)\b/gi, '')
      .replace(/[_]+/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/^[\s_\-–—:]+|[\s_\-–—:]+$/g, '')
      .trim();
    if (afterUnit && afterUnit.length >= 3) {
      topic = afterUnit.charAt(0).toUpperCase() + afterUnit.slice(1);
    }
  }

  return { unit, part, topic };
}

function isOpaqueNumericName(base: string): boolean {
  const compact = base.replace(/[\s_\-.]/g, '');
  if (compact.length >= 6 && /^\d+$/.test(compact)) return true;
  // Camera / WhatsApp auto-generated filenames like IMG_20260403_121000586 or IMG-20260629-WA0000
  if (/^(img|pic|doc|scan|cam|whatsappimage|screenshot)[\s_\-]*\d{6,}([\s_\-]*(wa\d+|\d+))*$/i.test(base.trim())) {
    return true;
  }
  return false;
}

/**
 * Normalizes a Drive filename or approved DB resource title without inventing missing metadata.
 */
export function parseResourceMeta(
  fileName: string,
  options?: {
    mimeType?: string;
    tab?: string;
    override?: ResourceMetadataOverride;
  }
): ParsedResourceMeta {
  const base = stripExtension(fileName);
  // Replace underscores with spaces so regex word boundaries match DEC_JAN_25, DBMS_Unit-3, etc.
  const cleaned = base.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  const fileFormat = detectFileFormat(options?.mimeType, fileName);
  const tabLower = (options?.tab ?? '').toLowerCase();
  const override = options?.override;

  const parsedExamType = override?.examType && override.examType !== 'unknown'
    ? override.examType
    : parseExamType(cleaned);

  const parsedReg = override?.regulation || parseRegulation(cleaned);
  const parsedSessionObj = parseExamSession(cleaned);

  const overrideSession =
    override?.examMonth && override?.examYear
      ? `${override.examMonth} ${override.examYear}`
      : override?.examMonth
        ? override.examMonth
        : override?.examYear
          ? `${override.examYear}`
          : null;

  const examSession = overrideSession ?? parsedSessionObj.examSession;
  const examYear = override?.examYear ?? parsedSessionObj.examYear;

  const unitInfo = parseUnitAndPart(cleaned);
  const unit = override?.unit !== undefined ? override.unit : unitInfo.unit;
  const part = unitInfo.part;
  const topic = unitInfo.topic;

  const isPYQ = tabLower.includes('pyq') || tabLower.includes('past');
  const opaque = isOpaqueNumericName(base);
  const overrideOpaque = Boolean(override?.title && isOpaqueNumericName(stripExtension(override.title)));
  const cleanOverrideTitle =
    override?.title && !overrideOpaque
      ? override.title.replace(/_/g, ' ').replace(/\s+/g, ' ').trim()
      : '';

  let primaryTitle = cleanOverrideTitle;
  let qualifier = '';
  let needsReview = false;

  if (isPYQ) {
    const typeLabel = formatExamTypeLabel(parsedExamType);
    if (cleanOverrideTitle) {
      primaryTitle = cleanOverrideTitle;
      qualifier = typeLabel;
    } else if (examSession) {
      primaryTitle = examSession;
      qualifier = typeLabel;
      if (parsedExamType === 'unknown' && (fileFormat === 'Image' || !/\b(dbms|cn|dm|daa|os|java|atcd|iai|pc|se)\b/i.test(cleaned))) {
        needsReview = true;
      }
    } else if (opaque || overrideOpaque) {
      primaryTitle = `Unlabelled paper (${fileFormat})`;
      qualifier = '';
      needsReview = true;
    } else {
      primaryTitle = cleaned || fileName;
      qualifier = typeLabel;
      if (parsedExamType === 'unknown') needsReview = true;
    }
  } else if (unit !== null && !cleanOverrideTitle) {
    primaryTitle = `Unit ${unit}`;
    if (part !== null && topic) {
      qualifier = `Part ${part} · ${topic}`;
    } else if (part !== null) {
      qualifier = `Part ${part}`;
    } else if (topic) {
      qualifier = topic;
    }
  } else if (cleanOverrideTitle) {
    primaryTitle = cleanOverrideTitle;
    if (unit !== null && !primaryTitle.toLowerCase().includes('unit')) {
      qualifier = `Unit ${unit}`;
    }
  } else if (opaque || overrideOpaque) {
    primaryTitle = `Unlabelled file (${fileFormat})`;
    qualifier = '';
    needsReview = true;
  } else {
    primaryTitle = cleaned.replace(/\s*-\s*/g, ' — ').trim() || fileName;
    if (tabLower.includes('question') && parsedExamType !== 'unknown') {
      qualifier = formatExamTypeLabel(parsedExamType);
    }
  }

  const displayTitle = qualifier && qualifier !== 'Needs metadata review'
    ? `${primaryTitle} · ${qualifier}`
    : primaryTitle;

  return {
    rawName: fileName,
    primaryTitle,
    qualifier,
    displayTitle,
    unit,
    part,
    topic,
    examType: parsedExamType,
    examSession,
    examYear,
    regulation: parsedReg,
    fileFormat,
    needsReview,
  };
}

/** Suggest a cleaner editable display title for Contribute uploads */
export function suggestTitleFromFilename(fileName: string, tab?: string): string {
  const parsed = parseResourceMeta(fileName, { tab });
  if (parsed.needsReview && isOpaqueNumericName(stripExtension(fileName))) {
    return '';
  }
  return parsed.displayTitle;
}

export interface UnitGroup<T> {
  key: string;
  unit: number | null;
  title: string;
  items: T[];
}

/** Group Notes into Unit 1..5 in numerical order, with unmapped items in Additional resources */
export function groupByUnit<T extends { meta: ParsedResourceMeta }>(items: T[]): UnitGroup<T>[] {
  const buckets = new Map<string, UnitGroup<T>>();

  for (const item of items) {
    const u = item.meta.unit;
    const key = u !== null && u >= 1 && u <= 5 ? `unit-${u}` : 'additional';
    if (!buckets.has(key)) {
      buckets.set(key, {
        key,
        unit: u !== null && u >= 1 && u <= 5 ? u : null,
        title: u !== null && u >= 1 && u <= 5 ? `Unit ${u}` : 'Additional resources',
        items: [],
      });
    }
    buckets.get(key)!.items.push(item);
  }

  const sortInsideUnit = (a: T, b: T) => {
    const pa = a.meta.part ?? 999;
    const pb = b.meta.part ?? 999;
    if (pa !== pb) return pa - pb;
    // Keep Problem sheets after numbered parts, before miscellaneous
    const aProb = /problem/i.test(a.meta.rawName) ? 1 : 0;
    const bProb = /problem/i.test(b.meta.rawName) ? 1 : 0;
    if (aProb !== bProb) return aProb - bProb;
    return a.meta.displayTitle.localeCompare(b.meta.displayTitle, undefined, { numeric: true });
  };

  const groups = Array.from(buckets.values());
  groups.sort((a, b) => {
    if (a.unit === null) return 1;
    if (b.unit === null) return -1;
    return a.unit - b.unit;
  });

  for (const g of groups) {
    g.items.sort(sortInsideUnit);
  }
  return groups;
}

/** Sort PYQs newest exam session first, placing unlabelled files last */
export function sortPYQs<T extends { meta: ParsedResourceMeta }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const ya = a.meta.examYear ?? 0;
    const yb = b.meta.examYear ?? 0;
    if (ya !== yb) return yb - ya;

    const ma = a.meta.examSession ? parseExamSession(a.meta.examSession).monthRank : 0;
    const mb = b.meta.examSession ? parseExamSession(b.meta.examSession).monthRank : 0;
    if (ma !== mb) return mb - ma;

    // Show Supplementary & Regular clearly grouped inside the same session
    const order: Record<ExamType, number> = { supply: 0, regular: 1, mid2: 2, mid1: 3, unknown: 4 };
    const ta = order[a.meta.examType];
    const tb = order[b.meta.examType];
    if (ta !== tb) return ta - tb;

    return a.meta.rawName.localeCompare(b.meta.rawName);
  });
}
