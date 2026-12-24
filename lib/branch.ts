import { BRANCHES, type BranchCode } from './subjects';

export type { BranchCode };

const SUPPORTED_PREFIXES: Array<{ prefix: string; branch: BranchCode; cohort: string }> = [
  { prefix: '24911A66', branch: 'CSE-AIML', cohort: '2024 regular batch' },
  { prefix: '24911A05', branch: 'CSE',      cohort: '2024 regular batch' },
  { prefix: '24911A67', branch: 'CSE-DS',   cohort: '2024 regular batch' },
  { prefix: '24911A12', branch: 'IT',       cohort: '2024 regular batch' },
  { prefix: '25915A66', branch: 'CSE-AIML', cohort: '2025 lateral entry batch' },
  { prefix: '25915A05', branch: 'CSE',      cohort: '2025 lateral entry batch' },
  { prefix: '25915A67', branch: 'CSE-DS',   cohort: '2025 lateral entry batch' },
  { prefix: '25915A12', branch: 'IT',       cohort: '2025 lateral entry batch' },
];

export const SUPPORTED_COHORTS_SUMMARY =
  'Currently open to 2024 regular (24911A…) and 2025 lateral entry (25915A…) students in CSE, CSE-AIML, CSE-DS, and IT.';

export interface RollEligibility {
  normalized: string;
  validFormat: boolean;
  supported: boolean;
  branch?: BranchCode;
  cohort?: string;
  reason?: 'format' | 'unsupported_cohort';
  message?: string;
}

export function evaluateRollEligibility(rawRoll: string): RollEligibility {
  const normalized = rawRoll.trim().toUpperCase();
  const formatOk = /^\d{2}91[15][A-Z]\d{2}[A-Z0-9]{2}$/.test(normalized);

  if (normalized.length !== 10 || !formatOk) {
    return {
      normalized,
      validFormat: false,
      supported: false,
      reason: 'format',
      message: 'Roll numbers should be 10 characters, like 24911A66J6 or 25915A0501.',
    };
  }

  const matched = SUPPORTED_PREFIXES.find((p) => normalized.startsWith(p.prefix));
  if (!matched) {
    return {
      normalized,
      validFormat: true,
      supported: false,
      reason: 'unsupported_cohort',
      message:
        'Your roll number looks valid, but this batch or branch does not have self-signup open yet. Request access below.',
    };
  }

  return {
    normalized,
    validFormat: true,
    supported: true,
    branch: matched.branch,
    cohort: matched.cohort,
  };
}

export function isValidCatalogBranch(branch?: string | null): branch is BranchCode {
  if (!branch) return false;
  return BRANCHES.some((b) => b.id === branch);
}

/**
 * Parses a student's roll number to determine their branch.
 */
export function getBranchFromRollNumber(rollNumber?: string): BranchCode {
  if (!rollNumber) return 'CSE-AIML';
  const roll = rollNumber.trim().toUpperCase();

  const exactPrefix = SUPPORTED_PREFIXES.find((p) => roll.startsWith(p.prefix));
  if (exactPrefix) return exactPrefix.branch;

  if (roll.includes('A66')) return 'CSE-AIML';
  if (roll.includes('A05')) return 'CSE';
  if (roll.includes('A67')) return 'CSE-DS';
  if (roll.includes('A12')) return 'IT';

  return 'CSE-AIML';
}

export function getBranchLabel(branch: string): string {
  switch (branch) {
    case 'CSE':
      return 'Computer Science Engineering';
    case 'CSE-AIML':
      return 'CSE — AI & ML';
    case 'CSE-DS':
      return 'CSE — Data Science';
    case 'IT':
      return 'Information Technology';
    default:
      return branch;
  }
}

export function getBranchShortLabel(branch: string): string {
  return BRANCHES.find((b) => b.id === branch)?.short ?? branch;
}

/** Mask roll number for any secondary/moderation-safe display if ever needed */
export function maskRollNumber(rollNumber?: string): string {
  if (!rollNumber || rollNumber.length < 4) return 'Student';
  return `${rollNumber.slice(0, 2)}••••${rollNumber.slice(-2)}`;
}

/**
 * Legacy helper retained for compatibility with any existing components.
 */
export function getBranchColor(branch: string): string {
  switch (branch) {
    case 'CSE':
    case 'CSE-AIML':
    case 'CSE-DS':
    case 'IT':
    default:
      return 'bg-accent text-on-accent';
  }
}
