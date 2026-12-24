export interface Subject {
  id: string;
  label: string;
  short: string;
  driveFolder: string;
  youtube?: { title: string; url: string }[];
}

export type BranchCode = 'CSE' | 'CSE-AIML' | 'CSE-DS' | 'IT';
export type SubjectGroupType = 'theory' | 'pe' | 'oe' | 'lab';
export type CoverageStatus = 'available' | 'partial' | 'coming_soon';
export type ResourceCategorySlug = 'notes' | 'pyq' | 'qbank' | 'syllabus' | 'textbook' | 'youtube';

export interface BranchMeta {
  id: BranchCode;
  short: string;
  label: string;
  fullName: string;
  description: string;
}

export const BRANCHES: BranchMeta[] = [
  {
    id: 'CSE',
    short: 'CSE',
    label: 'Computer Science Engineering',
    fullName: 'Computer Science & Engineering',
    description: 'Algorithms, operating systems, software engineering, and core computing',
  },
  {
    id: 'CSE-AIML',
    short: 'CSE-AIML',
    label: 'CSE — AI & ML',
    fullName: 'CSE — Artificial Intelligence & Machine Learning',
    description: 'Artificial intelligence, machine learning, DBMS, networks, and theory',
  },
  {
    id: 'CSE-DS',
    short: 'CSE-DS',
    label: 'CSE — Data Science',
    fullName: 'CSE — Data Science',
    description: 'Core computer science, algorithms, operating systems, and data foundations',
  },
  {
    id: 'IT',
    short: 'IT',
    label: 'Information Technology',
    fullName: 'Information Technology',
    description: 'Software systems, IoT foundations, quantitative methods, and networking',
  },
];

export const REQUESTABLE_BRANCHES = [
  { value: 'ECE', label: 'ECE — Electronics & Communication' },
  { value: 'EEE', label: 'EEE — Electrical & Electronics' },
  { value: 'CIVIL', label: 'Civil Engineering' },
  { value: 'MECH', label: 'Mechanical Engineering' },
  { value: 'OTHER', label: 'Other branch' },
] as const;

export interface ResourceCategoryMeta {
  slug: ResourceCategorySlug;
  /** Matches Google Drive folder name and legacy tab query string */
  tab: 'Notes' | 'PYQs' | 'Question Banks' | 'Syllabus' | 'Textbooks' | 'YouTube';
  label: string;
  shortLabel: string;
  dbType: ResourceCategorySlug;
  uploadable: boolean;
}

export const RESOURCE_CATEGORIES: ResourceCategoryMeta[] = [
  { slug: 'notes',    tab: 'Notes',          label: 'Notes',                 shortLabel: 'Notes',     dbType: 'notes',    uploadable: true },
  { slug: 'pyq',      tab: 'PYQs',           label: 'Past papers (PYQs)',    shortLabel: 'PYQs',      dbType: 'pyq',      uploadable: true },
  { slug: 'qbank',    tab: 'Question Banks', label: 'Question banks',        shortLabel: 'Q-Banks',   dbType: 'qbank',    uploadable: true },
  { slug: 'syllabus', tab: 'Syllabus',       label: 'Syllabus',              shortLabel: 'Syllabus',  dbType: 'syllabus', uploadable: true },
  { slug: 'textbook', tab: 'Textbooks',      label: 'Textbooks',             shortLabel: 'Textbooks', dbType: 'textbook', uploadable: true },
  { slug: 'youtube',  tab: 'YouTube',        label: 'Video playlists',       shortLabel: 'Videos',    dbType: 'youtube',  uploadable: true },
];

export function getCategoryByParam(param?: string | null): ResourceCategoryMeta {
  if (!param) return RESOURCE_CATEGORIES[0];
  const lower = param.toLowerCase().trim();
  const match = RESOURCE_CATEGORIES.find(
    (c) =>
      c.slug === lower ||
      c.tab.toLowerCase() === lower ||
      c.dbType === lower ||
      (lower === 'pyqs' && c.slug === 'pyq') ||
      (lower === 'past-papers' && c.slug === 'pyq') ||
      (lower === 'question-banks' && c.slug === 'qbank') ||
      (lower === 'qb' && c.slug === 'qbank') ||
      (lower === 'textbooks' && c.slug === 'textbook') ||
      (lower === 'videos' && c.slug === 'youtube')
  );
  return match ?? RESOURCE_CATEGORIES[0];
}

export const ACTIVE_SEM = 5;
export const DEFAULT_ACADEMIC_SEM = ACTIVE_SEM;

export interface SemesterMeta {
  semester: number;
  year: number;
  term: number;
  code: string; // e.g. '2-2'
  label: string; // e.g. 'Semester 4'
  shortLabel: string; // e.g. '2-2 · Sem 4'
  fullLabel: string; // e.g. 'Year 2 · 2-2 · Sem 4'
}

export const SEMESTER_META: Record<number, SemesterMeta> = {
  1: { semester: 1, year: 1, term: 1, code: '1-1', label: 'Semester 1', shortLabel: '1-1 · Sem 1', fullLabel: 'Year 1 · 1-1 · Sem 1' },
  2: { semester: 2, year: 1, term: 2, code: '1-2', label: 'Semester 2', shortLabel: '1-2 · Sem 2', fullLabel: 'Year 1 · 1-2 · Sem 2' },
  3: { semester: 3, year: 2, term: 1, code: '2-1', label: 'Semester 3', shortLabel: '2-1 · Sem 3', fullLabel: 'Year 2 · 2-1 · Sem 3' },
  4: { semester: 4, year: 2, term: 2, code: '2-2', label: 'Semester 4', shortLabel: '2-2 · Sem 4', fullLabel: 'Year 2 · 2-2 · Sem 4' },
  5: { semester: 5, year: 3, term: 1, code: '3-1', label: 'Semester 5', shortLabel: '3-1 · Sem 5', fullLabel: 'Year 3 · 3-1 · Sem 5' },
  6: { semester: 6, year: 3, term: 2, code: '3-2', label: 'Semester 6', shortLabel: '3-2 · Sem 6', fullLabel: 'Year 3 · 3-2 · Sem 6' },
  7: { semester: 7, year: 4, term: 1, code: '4-1', label: 'Semester 7', shortLabel: '4-1 · Sem 7', fullLabel: 'Year 4 · 4-1 · Sem 7' },
  8: { semester: 8, year: 4, term: 2, code: '4-2', label: 'Semester 8', shortLabel: '4-2 · Sem 8', fullLabel: 'Year 4 · 4-2 · Sem 8' },
};

export const SEM_LABELS: Record<number, string> = {
  1: 'Semester 1', 2: 'Semester 2', 3: 'Semester 3', 4: 'Semester 4',
  5: 'Semester 5', 6: 'Semester 6', 7: 'Semester 7', 8: 'Semester 8',
};

export function getSemesterMeta(semester: number): SemesterMeta {
  return SEMESTER_META[semester] ?? {
    semester,
    year: Math.ceil(semester / 2),
    term: semester % 2 === 1 ? 1 : 2,
    code: `${Math.ceil(semester / 2)}-${semester % 2 === 1 ? 1 : 2}`,
    label: `Semester ${semester}`,
    shortLabel: `Sem ${semester}`,
    fullLabel: `Semester ${semester}`,
  };
}

// ─── SEMESTER 5 SUBJECTS ──────────────────────────────────────────
export const SEM5_SUBJECTS: Record<string, { theory: Subject[]; lab?: Subject[] }> = {
  'CSE-AIML': {
    theory: [
      { id: 'CN',      label: 'Computer Networks',                        short: 'CN',      driveFolder: 'CN'      },
      { id: 'DAA',     label: 'Design and Analysis of Algorithms',        short: 'DAA',     driveFolder: 'DAA'     },
      { id: 'EML',     label: 'Essentials of Machine Learning',           short: 'EML',     driveFolder: 'EML'     },
      { id: 'GS',      label: 'Gender Sensitization',                     short: 'GS',      driveFolder: 'GS'      },
      { id: 'PE-IDS',  label: 'Introduction to Data Science',             short: 'IDS',     driveFolder: 'PE-IDS'  },
      { id: 'PE-CS',   label: 'Cyber Security',                           short: 'CS',      driveFolder: 'PE-CS'   },
      { id: 'PE-OOAD', label: 'Object Oriented Analysis and Design',      short: 'OOAD',    driveFolder: 'PE-OOAD' },
      { id: 'OE-DM',   label: 'Disaster Management',                      short: 'DM',      driveFolder: 'OE-DM'   },
      { id: 'OE-SE',   label: 'Sustainable Energy',                       short: 'SE',      driveFolder: 'OE-SE'   },
      { id: 'OE-EOM',  label: 'Essentials of Marketing',                  short: 'EoM',     driveFolder: 'OE-EOM'  },
    ],
    lab: [
      { id: 'Flutter-Lab', label: 'Flutter Lab',            short: 'Flutter', driveFolder: 'Flutter Lab' },
      { id: 'CN-Lab',      label: 'Computer Networks Lab',  short: 'CN Lab',  driveFolder: 'CN Lab'      },
      { id: 'ML-Lab',      label: 'Machine Learning Lab',   short: 'ML Lab',  driveFolder: 'ML Lab'      },
    ],
  },
  'CSE': {
    theory: [
      { id: 'CN', label: 'Computer Networks', short: 'CN', driveFolder: 'CN' },
    ],
  },
  'CSE-DS': {
    theory: [
      { id: 'CN', label: 'Computer Networks', short: 'CN', driveFolder: 'CN' },
    ],
  },
  'IT': {
    theory: [
      { id: 'CN', label: 'Computer Networks', short: 'CN', driveFolder: 'CN' },
    ],
  },
};

// ─── SEMESTER 4 SUBJECTS ──────────────────────────────────────────
export const SEM4_SUBJECTS: Record<string, { theory: Subject[]; lab?: Subject[] }> = {
  'CSE-AIML': {
    theory: [
      {
        id: 'DM',
        label: 'Discrete Mathematics',
        short: 'DM',
        driveFolder: 'DM',
        youtube: [
          {
            title: 'Discrete Mathematics - Full Playlist',
            url: 'https://youtube.com/playlist?list=PLXj4XH7LcRfBB-4hXp4XI84HOCWkaBD63',
          },
        ],
      },
      {
        id: 'ATCD',
        label: 'Automata Theory & Compiler Design',
        short: 'ATCD',
        driveFolder: 'AT&CD',
        youtube: [
          {
            title: 'Automata Theory & Compiler Design - Full Playlist',
            url: 'https://youtube.com/playlist?list=PLLOxZwkBK52AwK39Lh1Ny6xbwVPH7QDJg',
          },
        ],
      },
      {
        id: 'DBMS',
        label: 'Database Management Systems',
        short: 'DBMS',
        driveFolder: 'DBMS',
        youtube: [
          {
            title: 'DBMS - Full Playlist',
            url: 'https://youtube.com/playlist?list=PLqcuf9-ILPYAjSxpAssMGrWsTOE5-111e',
          },
        ],
      },
      { id: 'IAI', label: 'Introduction to Artificial Intelligence', short: 'IAI', driveFolder: 'IAI' },
      {
        id: 'OOPs-Java',
        label: 'OOPs through Java',
        short: 'JAVA',
        driveFolder: 'JAVA',
        youtube: [
          {
            title: 'Java OOPs - Full Playlist',
            url: 'https://youtube.com/playlist?list=PLXj4XH7LcRfDlQklXu3Hrtru-bm2dJ9Df',
          },
        ],
      },
      { id: 'PC', label: 'Professional Communication', short: 'PC', driveFolder: 'PC' },
    ],
    lab: [
      { id: 'DBMS-Lab',      label: 'DBMS Lab',              short: 'DBMS Lab', driveFolder: 'DBMS-Lab'      },
      { id: 'PROLOG-Lab',    label: 'PROLOG Lab',            short: 'Prolog',   driveFolder: 'PROLOG-Lab'    },
      { id: 'OOPs-Java-Lab', label: 'OOPs through Java Lab', short: 'Java Lab', driveFolder: 'OOPs-Java-Lab' },
    ],
  },
  'CSE': {
    theory: [
      { id: 'DAA', label: 'Design & Analysis of Algorithms', short: 'DAA', driveFolder: 'DAA' },
      { id: 'OS',  label: 'Operating Systems',               short: 'OS',  driveFolder: 'OS'  },
      {
        id: 'OOPs-Java',
        label: 'OOPs through Java',
        short: 'JAVA',
        driveFolder: 'JAVA',
        youtube: [
          {
            title: 'Java OOPs - Full Playlist',
            url: 'https://youtube.com/playlist?list=PLXj4XH7LcRfDlQklXu3Hrtru-bm2dJ9Df',
          },
        ],
      },
      { id: 'SE',  label: 'Software Engineering',                    short: 'SE',  driveFolder: 'SE'  },
      { id: 'IAI', label: 'Introduction to Artificial Intelligence', short: 'IAI', driveFolder: 'IAI' },
      { id: 'PC',  label: 'Professional Communication',              short: 'PC',  driveFolder: 'PC'  },
    ],
    lab: [
      { id: 'OOPs-Java-Lab', label: 'OOPs through Java Lab', short: 'Java Lab', driveFolder: 'OOPs-Java-Lab' },
      { id: 'Nodejs-Lab',    label: 'Node.js Lab',           short: 'Node Lab', driveFolder: 'Nodejs-Lab'    },
      { id: 'OS-Lab',        label: 'Operating Systems Lab', short: 'OS Lab',   driveFolder: 'OS-Lab'        },
    ],
  },
  'CSE-DS': {
    theory: [
      { id: 'DAA', label: 'Design & Analysis of Algorithms', short: 'DAA', driveFolder: 'DAA' },
      { id: 'OS',  label: 'Operating Systems',               short: 'OS',  driveFolder: 'OS'  },
      {
        id: 'OOPs-Java',
        label: 'OOPs through Java',
        short: 'JAVA',
        driveFolder: 'JAVA',
        youtube: [
          {
            title: 'Java OOPs - Full Playlist',
            url: 'https://youtube.com/playlist?list=PLXj4XH7LcRfDlQklXu3Hrtru-bm2dJ9Df',
          },
        ],
      },
      { id: 'SE',  label: 'Software Engineering',                    short: 'SE',  driveFolder: 'SE'  },
      { id: 'IAI', label: 'Introduction to Artificial Intelligence', short: 'IAI', driveFolder: 'IAI' },
      { id: 'PC',  label: 'Professional Communication',              short: 'PC',  driveFolder: 'PC'  },
    ],
    lab: [
      { id: 'OOPs-Java-Lab', label: 'OOPs through Java Lab', short: 'Java Lab', driveFolder: 'OOPs-Java-Lab' },
      { id: 'Nodejs-Lab',    label: 'Node.js Lab',           short: 'Node Lab', driveFolder: 'Nodejs-Lab'    },
      { id: 'OS-Lab',        label: 'Operating Systems Lab', short: 'OS Lab',   driveFolder: 'OS-Lab'        },
    ],
  },
  'IT': {
    theory: [
      { id: 'DAA', label: 'Design & Analysis of Algorithms', short: 'DAA', driveFolder: 'DAA' },
      { id: 'OS',  label: 'Operating Systems',               short: 'OS',  driveFolder: 'OS'  },
      {
        id: 'OOPs-Java',
        label: 'OOPs through Java',
        short: 'JAVA',
        driveFolder: 'JAVA',
        youtube: [
          {
            title: 'Java OOPs - Full Playlist',
            url: 'https://youtube.com/playlist?list=PLXj4XH7LcRfDlQklXu3Hrtru-bm2dJ9Df',
          },
        ],
      },
      { id: 'SE',   label: 'Software Engineering',                     short: 'SE',   driveFolder: 'SE'    },
      { id: 'FIoT', label: 'Foundations of IoT',                       short: 'FIoT', driveFolder: 'F IoT' },
      { id: 'QMLR', label: 'Quantitative Methods & Linear Regression', short: 'QMLR', driveFolder: 'QMLR'  },
    ],
    lab: [
      { id: 'OOPs-Java-Lab', label: 'OOPs through Java Lab', short: 'Java Lab', driveFolder: 'OOPs-Java-Lab' },
      { id: 'Nodejs-Lab',    label: 'Node.js Lab',           short: 'Node Lab', driveFolder: 'Nodejs-Lab'    },
      { id: 'OS-Lab',        label: 'Operating Systems Lab', short: 'OS Lab',   driveFolder: 'OS-Lab'        },
    ],
  },
};

export const ALL_SUBJECTS: Record<number, Record<string, { theory: Subject[]; lab?: Subject[] }>> = {
  4: SEM4_SUBJECTS,
  5: SEM5_SUBJECTS,
};

/**
 * Returns subjects strictly for the requested branch and semester.
 * Never falls back to Semester 4 when another semester is unavailable.
 */
export function getBranchSubjects(
  branch: string,
  semester: number
): { theory: Subject[]; lab?: Subject[] } | undefined {
  return ALL_SUBJECTS[semester]?.[branch];
}

/**
 * Returns all branch codes that share a given subjectId for the specified semester.
 * Used to enable cross-branch resource visibility for common subjects.
 */
export function getSharedBranches(subjectId: string, semester: number): string[] {
  const configMap = ALL_SUBJECTS[semester];
  if (!configMap) return [];

  const sharedBranches: string[] = [];
  for (const [branch, config] of Object.entries(configMap)) {
    const allSubjects = [...(config.theory || []), ...(config.lab || [])];
    if (allSubjects.some((s) => s.id === subjectId)) {
      sharedBranches.push(branch);
    }
  }
  return sharedBranches;
}

export function classifySubject(subject: Subject, isLabList = false): SubjectGroupType {
  if (isLabList || subject.id.toLowerCase().endsWith('-lab')) return 'lab';
  if (subject.id.startsWith('PE-')) return 'pe';
  if (subject.id.startsWith('OE-')) return 'oe';
  return 'theory';
}

export const SUBJECT_TYPE_LABELS: Record<SubjectGroupType, string> = {
  theory: 'Theory',
  pe:     'Professional elective',
  oe:     'Open elective',
  lab:    'Lab',
};

export const SUBJECT_TYPE_SHORT: Record<SubjectGroupType, string> = {
  theory: 'Theory',
  pe:     'PE',
  oe:     'OE',
  lab:    'Lab',
};

export interface GroupedSubjects {
  theory: Subject[];
  pe: Subject[];
  oe: Subject[];
  lab: Subject[];
  total: number;
}

export function groupBranchSubjects(branch: string, semester: number): GroupedSubjects | null {
  const data = getBranchSubjects(branch, semester);
  if (!data) return null;
  const theory = data.theory.filter((s) => classifySubject(s) === 'theory');
  const pe = data.theory.filter((s) => classifySubject(s) === 'pe');
  const oe = data.theory.filter((s) => classifySubject(s) === 'oe');
  const lab = data.lab ?? [];
  return { theory, pe, oe, lab, total: data.theory.length + lab.length };
}

export function getSemesterCoverage(branch: string, semester: number): {
  status: CoverageStatus;
  subjectCount: number;
  theoryCount: number;
  labCount: number;
  label: string;
} {
  const data = getBranchSubjects(branch, semester);
  if (!data) {
    return { status: 'coming_soon', subjectCount: 0, theoryCount: 0, labCount: 0, label: 'Coming soon' };
  }
  const theoryCount = data.theory.length;
  const labCount = data.lab?.length ?? 0;
  const subjectCount = theoryCount + labCount;
  if (subjectCount === 0) {
    return { status: 'coming_soon', subjectCount: 0, theoryCount: 0, labCount: 0, label: 'Coming soon' };
  }
  // Treat fewer than 4 listed subjects as partial coverage (e.g. Sem 5 CSE/CSE-DS/IT currently list only CN)
  if (subjectCount < 4) {
    return {
      status: 'partial',
      subjectCount,
      theoryCount,
      labCount,
      label: `${subjectCount} subject${subjectCount !== 1 ? 's' : ''} available`,
    };
  }
  return {
    status: 'available',
    subjectCount,
    theoryCount,
    labCount,
    label: `${subjectCount} subjects`,
  };
}

export function getAvailableSemesters(branch: string): number[] {
  return Object.keys(ALL_SUBJECTS)
    .map(Number)
    .filter((sem) => {
      const cov = getSemesterCoverage(branch, sem);
      return cov.status !== 'coming_soon';
    })
    .sort((a, b) => a - b);
}

export function getBranchCoverageSummary(branch: string): {
  availableSemesters: number[];
  partialSemesters: number[];
  totalSubjects: number;
  summaryText: string;
  hasPartial: boolean;
} {
  const availableSemesters: number[] = [];
  const partialSemesters: number[] = [];
  let totalSubjects = 0;

  for (let sem = 1; sem <= 8; sem++) {
    const cov = getSemesterCoverage(branch, sem);
    if (cov.status === 'available') {
      availableSemesters.push(sem);
      totalSubjects += cov.subjectCount;
    } else if (cov.status === 'partial') {
      partialSemesters.push(sem);
      totalSubjects += cov.subjectCount;
    }
  }

  const all = [...availableSemesters, ...partialSemesters].sort((a, b) => a - b);
  let summaryText = 'Coming soon';
  if (all.length === 0) {
    summaryText = 'No semesters published yet';
  } else if (partialSemesters.length === 0) {
    const codes = all.map((s) => `${getSemesterMeta(s).code} (Sem ${s})`).join(', ');
    summaryText = `Published: ${codes}`;
  } else {
    const fullCodes = availableSemesters.map((s) => `Sem ${s}`).join(', ');
    const partCodes = partialSemesters.map((s) => `Sem ${s} (partial)`).join(', ');
    summaryText = [fullCodes, partCodes].filter(Boolean).join(' · ');
  }

  return {
    availableSemesters: all,
    partialSemesters,
    totalSubjects,
    summaryText,
    hasPartial: partialSemesters.length > 0,
  };
}

export function getSubjectById(
  branch: string,
  semester: number,
  subjectId: string
): { subject: Subject; type: SubjectGroupType } | null {
  const config = getBranchSubjects(branch, semester);
  if (!config) return null;
  const decoded = decodeURIComponent(subjectId);
  const theoryMatch = config.theory.find((s) => s.id === decoded);
  if (theoryMatch) return { subject: theoryMatch, type: classifySubject(theoryMatch, false) };
  const labMatch = (config.lab ?? []).find((s) => s.id === decoded);
  if (labMatch) return { subject: labMatch, type: 'lab' };
  return null;
}

export function findSubjectSemesters(
  subjectId: string,
  preferredBranch?: string
): Array<{ branch: string; semester: number; subject: Subject; type: SubjectGroupType }> {
  const matches: Array<{ branch: string; semester: number; subject: Subject; type: SubjectGroupType }> = [];
  for (const [semStr, branchMap] of Object.entries(ALL_SUBJECTS)) {
    const sem = Number(semStr);
    for (const [branch, config] of Object.entries(branchMap)) {
      if (preferredBranch && branch !== preferredBranch) continue;
      for (const s of config.theory) {
        if (s.id === subjectId) matches.push({ branch, semester: sem, subject: s, type: classifySubject(s, false) });
      }
      for (const s of config.lab ?? []) {
        if (s.id === subjectId) matches.push({ branch, semester: sem, subject: s, type: 'lab' });
      }
    }
  }
  if (matches.length === 0 && preferredBranch) {
    return findSubjectSemesters(subjectId);
  }
  return matches.sort((a, b) => b.semester - a.semester);
}

/** Student-friendly aliases for intelligent zero-AI search */
export const SUBJECT_ALIASES: Record<string, string[]> = {
  'DBMS':          ['dbms', 'database', 'databases', 'sql', 'rdbms', 'db'],
  'DBMS-Lab':      ['dbms lab', 'database lab', 'sql lab', 'dbms record', 'dbms manual'],
  'CN':            ['cn', 'networks', 'computer networks', 'networking', 'tcp', 'osi'],
  'CN-Lab':        ['cn lab', 'networks lab', 'networking lab', 'computer networks lab'],
  'DAA':           ['daa', 'algorithms', 'design and analysis', 'algo'],
  'EML':           ['eml', 'ml', 'machine learning', 'essentials of ml'],
  'ML-Lab':        ['ml lab', 'machine learning lab'],
  'Flutter-Lab':   ['flutter', 'flutter lab', 'dart', 'mobile app lab'],
  'GS':            ['gs', 'gender', 'gender sensitization'],
  'PE-IDS':        ['ids', 'data science', 'intro to data science', 'introduction to data science'],
  'PE-CS':         ['cs', 'cyber', 'cyber security', 'cybersecurity', 'security'],
  'PE-OOAD':       ['ooad', 'uml', 'object oriented analysis'],
  'OE-DM':         ['dm', 'disaster', 'disaster management'],
  'OE-SE':         ['se', 'sustainable', 'sustainable energy', 'energy'],
  'OE-EOM':        ['eom', 'marketing', 'essentials of marketing'],
  'DM':            ['dm', 'discrete', 'discrete math', 'discrete maths', 'discrete mathematics', 'mfcs'],
  'ATCD':          ['atcd', 'automata', 'compiler', 'flat', 'toc', 'compiler design'],
  'IAI':           ['iai', 'ai', 'artificial intelligence', 'intro to ai'],
  'OOPs-Java':     ['java', 'oops', 'oop', 'oops through java', 'core java'],
  'OOPs-Java-Lab': ['java lab', 'oops lab', 'java record', 'oops java lab', 'java manual'],
  'PC':            ['pc', 'communication', 'professional communication', 'english'],
  'PROLOG-Lab':    ['prolog', 'prolog lab', 'ai lab'],
  'OS':            ['os', 'operating system', 'operating systems'],
  'OS-Lab':        ['os lab', 'operating systems lab'],
  'SE':            ['se', 'software', 'software engineering'],
  'Nodejs-Lab':    ['node', 'nodejs', 'node.js', 'node lab', 'web lab'],
  'FIoT':          ['fiot', 'iot', 'internet of things', 'foundations of iot'],
  'QMLR':          ['qmlr', 'quantitative', 'regression', 'linear regression', 'stats'],
};
